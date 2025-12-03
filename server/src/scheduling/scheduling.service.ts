import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../../prisma/generated/client';
import {
  DAYS_OF_WEEK,
  SECTION_CAPACITY_DEFAULT,
  TEACHER_MAX_HOURS_PER_DAY,
  TIME_INDEX,
  TIME_SLOTS,
} from './constants';
import { RoundRobinAllocator } from './utils';
import { toMinutes } from '../common/time-conflicts';
import {
  SectionWithDetails,
  SimulationResult,
  RoomWithType,
  PlannedSchedule,
} from './types';

@Injectable()
export class SchedulingService {
  private readonly logger = new Logger(SchedulingService.name);

  constructor(private prisma: PrismaService) {}

  async generateSchedule(semesterId: number) {
    return this.prisma.client.$transaction(async (tx) => {
      const semester = await tx.semesters.findUnique({
        where: { id: semesterId },
      });
      if (!semester) {
        throw new NotFoundException('Semester not found');
      }

      // Ensure there are course sections for this semester before scheduling.
      await this.ensureSectionsForSemester(
        tx,
        semesterId,
        semester.order_in_year,
      );

      // Idempotency: clear any existing schedules for sections in this semester
      await tx.schedules.deleteMany({
        where: { section: { semesterId } },
      });

      let sections = (await tx.coursesections.findMany({
        where: { semesterId },
        include: {
          course: { include: { specializations: true } },
          teacher: true,
          room: { include: { room_types: true } },
          semester: true,
        },
      })) as SectionWithDetails[];

      sections = await this.sortSectionsByPriority(sections);

      // Preload classrooms so we can auto-correct obviously wrong room assignments
      // (e.g., core math courses scheduled in gyms) based on specialization room_type.
      const allRooms: RoomWithType[] = await tx.classrooms.findMany({
        include: { room_types: true },
      });
      const roomsByType = new RoundRobinAllocator<RoomWithType>();
      for (const room of allRooms) {
        roomsByType.add(room.room_type_id, room);
      }

      // Multi-attempt greedy for better placement (backtracking approx via varied seeds)
      const best = this.runMultipleSimulations(sections, allRooms);

      const skippedSectionIds = best.skippedSectionIds;
      const unplaced = best.unplaced;
      const schedules = best.schedules;

      // Apply best room fixes (from first pass, using best sim rooms? Simplified: re-run room fix with original roomsByType for consistency)
      for (const section of sections) {
        if (skippedSectionIds.includes(section.id)) continue;
        const requiredRoomTypeId = section.course.specializations.room_type_id;
        if (section.room.room_type_id !== requiredRoomTypeId) {
          const newRoom = roomsByType.getNext(requiredRoomTypeId);
          if (newRoom) {
            await tx.coursesections.update({
              where: { id: section.id },
              data: { roomId: newRoom.id },
            });
            section.room = newRoom;
          }
        }
      }

      // Global validations
      // Teacher weekly hours (<=20h = 4*5)
      const teacherWeeklyHours = new Map<number, number>();
      for (const s of schedules) {
        const minutes = toMinutes(s.endTime) - toMinutes(s.startTime);
        const section = sections.find((sec) => sec.id === s.sectionId)!;
        const teacherId = section.teacherId;
        teacherWeeklyHours.set(
          teacherId,
          (teacherWeeklyHours.get(teacherId) || 0) + minutes / 60,
        );
      }
      const maxTeacherWeek = 20;
      const overTeachers = Array.from(teacherWeeklyHours.entries()).filter(
        ([_, h]) => h > maxTeacherWeek,
      );
      if (overTeachers.length > 0) {
        this.logger.warn(
          `Teachers over weekly limit: ${overTeachers.map(([id, h]) => `${id}:${h.toFixed(1)}h`)}`,
        );
      }

      // Total school hours <= rooms * 35h/week
      const totalHours = schedules.reduce(
        (sum, s) => sum + (toMinutes(s.endTime) - toMinutes(s.startTime)) / 60,
        0,
      );
      const maxSchoolHours = allRooms.length * 35;
      if (totalHours > maxSchoolHours) {
        this.logger.error(
          `Over school capacity: ${totalHours.toFixed(1)}h > ${maxSchoolHours}h`,
        );
      }

      // Batch insert best schedules
      if (schedules.length > 0) {
        await tx.schedules.createMany({ data: schedules });
      }

      return {
        schedules,
        skippedSectionIds,
        unplaced,
        stats: {
          totalHours: totalHours.toFixed(1),
          maxSchoolCapacity: maxSchoolHours,
          overWeeklyTeachers: overTeachers.length,
        },
      };
    });
  }

  async getSchedulesUtilization(semesterId: number) {
    const schedules = await this.prisma.client.schedules.findMany({
      where: { section: { semesterId } },
      include: {
        section: {
          include: {
            teacher: true,
            room: true,
          },
        },
      },
    });

    const totalRoomWeeklyMinutes = DAYS_OF_WEEK.length * TIME_SLOTS.length * 60;
    const totalTeacherWeeklyMinutes =
      DAYS_OF_WEEK.length * TEACHER_MAX_HOURS_PER_DAY * 60;

    type Util = { id: number; name: string; minutes: number };
    const roomTracker = new Map<number, Util>();
    const teacherTracker = new Map<number, Util>();

    const add = (
      map: Map<number, Util>,
      id: number,
      name: string,
      minutes: number,
    ) => {
      const e = map.get(id) ?? { id, name, minutes: 0 };
      e.minutes += minutes;
      map.set(id, e);
    };

    for (const s of schedules) {
      const minutes = toMinutes(s.endTime) - toMinutes(s.startTime);
      const room = s.section.room;
      if (room) add(roomTracker, room.id, room.name, minutes);

      const teacher = s.section.teacher;
      if (teacher)
        add(
          teacherTracker,
          teacher.id,
          `${teacher.first_name} ${teacher.last_name}`,
          minutes,
        );
    }

    const toRoomResult = (map: Map<number, Util>) =>
      Array.from(map.values()).map((e) => ({
        ...e,
        totalWeeklyMinutes: totalRoomWeeklyMinutes,
        utilization: e.minutes / totalRoomWeeklyMinutes,
      }));

    const toTeacherResult = (map: Map<number, Util>) =>
      Array.from(map.values()).map((e) => ({
        ...e,
        totalWeeklyMinutes: totalTeacherWeeklyMinutes,
        utilization: e.minutes / totalTeacherWeeklyMinutes,
      }));

    return {
      rooms: toRoomResult(roomTracker),
      teachers: toTeacherResult(teacherTracker),
    };
  }

  async getScheduleDetails(semesterId: number) {
    const sections = await this.prisma.client.coursesections.findMany({
      where: { semesterId },
      include: {
        course: true,
        teacher: true,
        room: true,
        schedules: true,
        enrollments: {
          where: {
            status: { in: ['ENROLLED', 'PENDING'] },
          },
          select: { id: true },
        },
      },
    });

    return {
      sections: sections.map((section) => ({
        id: section.id,
        sectionNum: section.sectionNum,
        course: {
          id: section.course.id,
          code: section.course.code,
          name: section.course.name,
          type: section.course.course_type,
          specializationId: section.course.specialization_id,
        },
        teacher: section.teacher
          ? {
              id: section.teacher.id,
              firstName: section.teacher.first_name,
              lastName: section.teacher.last_name,
            }
          : null,
        room: section.room
          ? {
              id: section.room.id,
              name: section.room.name,
            }
          : null,
        schedules: section.schedules.map((s) => ({
          id: s.id,
          day: s.day,
          startTime: s.startTime,
          endTime: s.endTime,
        })),
        enrollmentCount: section.enrollments.length,
        capacity: section.capacity,
      })),
    };
  }

  async getPrerequisiteChain(courseId: number): Promise<Set<number>> {
    const chain = new Set<number>();
    let currentId: number | null = courseId;
    const visited = new Set<number>();

    while (currentId != null) {
      if (visited.has(currentId)) break; // Cycle detection
      visited.add(currentId);

      const course = await this.prisma.client.courses.findFirst({
        where: { id: currentId },
      });

      if (!course || course.prerequisite_id == null) {
        break;
      }

      chain.add(course.prerequisite_id);
      currentId = course.prerequisite_id;
    }

    return chain;
  }

  async ensureSectionsForSemester(
    tx: Prisma.TransactionClient,
    semesterId: number,
    semesterOrder?: number,
  ) {
    const existingCount = await tx.coursesections.count({
      where: { semesterId },
    });
    if (existingCount > 0) {
      return;
    }

    // Prepare to create sections; we'll re-check right before committing
    const sectionRows: Prisma.coursesectionsCreateManyInput[] = [];

    const courseWhere: Prisma.coursesWhereInput = {};
    if (typeof semesterOrder === 'number') {
      courseWhere.semester_order = semesterOrder;
    }

    // Load courses for this semester order along with their specialization
    const courses = await tx.courses.findMany({
      where: courseWhere,
      include: { specializations: true },
    });
    if (!courses.length) return;

    // Load teachers and group them by specialization so courses are only
    // assigned to teachers in the matching subject area.
    const teachers = await tx.teachers.findMany();
    const rooms = await tx.classrooms.findMany();
    if (!teachers.length || !rooms.length) return;

    const teachersBySpec = new RoundRobinAllocator<{
      id: number;
      specialization_id: number;
    }>();

    for (const t of teachers) {
      const specializationId = t.specialization_id;
      if (specializationId == null) continue;
      teachersBySpec.add(specializationId, t);
    }

    // Group rooms by room_type_id so we can honor specialization -> room_type
    const roomsByType = new RoundRobinAllocator<{
      id: number;
      room_type_id: number;
    }>();

    const globalRooms = new RoundRobinAllocator<{
      id: number;
      room_type_id: number;
    }>();
    const GLOBAL_ROOM_KEY = 0;

    for (const r of rooms) {
      // Add to typed bucket
      const roomTypeId = r.room_type_id;
      if (roomTypeId != null) {
        roomsByType.add(roomTypeId, r);
      }
      // Add to global bucket (for fallback round-robin)
      globalRooms.add(GLOBAL_ROOM_KEY, r);
    }

    for (const course of courses) {
      const specializationId = course.specialization_id;

      if (!teachersBySpec.hasItems(specializationId)) {
        this.logger.warn(
          `No teacher with specialization ${specializationId} available for course ${course.id} (${course.code}). Skipping auto-created section.`,
        );
        continue;
      }

      // Estimate demand based on eligible students by grade range.
      let studentWhere: Prisma.studentsWhereInput = {};
      if (course.grade_level_min != null || course.grade_level_max != null) {
        const gradeFilter: Prisma.IntFilter = {};
        if (course.grade_level_min != null) {
          gradeFilter.gte = course.grade_level_min;
        }
        if (course.grade_level_max != null) {
          gradeFilter.lte = course.grade_level_max;
        }
        studentWhere = { ...studentWhere, grade_level: gradeFilter };
      }

      const eligibleCount = await tx.students.count({
        where: studentWhere,
      });

      if (!eligibleCount) {
        // No obvious target population; skip auto-creating sections for this course.
        this.logger.debug(
          `No eligible students found for course ${course.id} (${course.code}); skipping auto-created sections.`,
        );
        continue;
      }

      const capacityPerSection = SECTION_CAPACITY_DEFAULT;
      // Heuristic: assume most students in range will eventually need core
      // courses, while a smaller fraction will choose each elective.
      const demandFactor = course.course_type === 'core' ? 0.8 : 0.3;
      const approximateDemand = Math.max(
        1,
        Math.ceil(eligibleCount * demandFactor),
      );
      const sectionsToCreate = Math.max(
        1,
        Math.ceil(approximateDemand / capacityPerSection),
      );

      // Determine required room type from specialization, if any.
      const requiredRoomTypeId = course.specializations.room_type_id;

      for (let i = 0; i < sectionsToCreate; i += 1) {
        const teacher = teachersBySpec.getNext(specializationId);
        if (!teacher) break;

        let room: { id: number; room_type_id: number } | undefined;
        if (requiredRoomTypeId) {
          room = roomsByType.getNext(requiredRoomTypeId);
          if (!room) {
            this.logger.warn(
              `No room with room_type_id ${requiredRoomTypeId} available for course ${course.id} (${course.code}). Skipping remaining auto-created sections.`,
            );
            break;
          }
        } else {
          // No specific room type requirement; use global round-robin.
          room = globalRooms.getNext(GLOBAL_ROOM_KEY);
        }

        if (!room) break;

        sectionRows.push({
          courseId: course.id,
          sectionNum: i + 1,
          teacherId: teacher.id,
          roomId: room.id,
          semesterId,
          capacity: capacityPerSection,
        });
      }
    }

    // Re-check for race condition: if another transaction created sections, skip
    const recheckCount = await tx.coursesections.count({
      where: { semesterId },
    });
    if (recheckCount > 0) {
      this.logger.warn(
        `Race detected: sections already created for semester ${semesterId}. Skipping.`,
      );
      return;
    }

    // Batch insert all sections
    if (sectionRows.length > 0) {
      await tx.coursesections.createMany({
        data: sectionRows,
      });
    }
  }

  private fixSectionRooms(
    sections: SectionWithDetails[],
    roomsByType: RoundRobinAllocator<RoomWithType>,
    tx: Prisma.TransactionClient | null,
    skippedIds?: Set<number>,
  ): void {
    for (const section of sections) {
      const requiredRoomTypeId = section.course.specializations.room_type_id;
      const assignedRoom = section.room;

      if (assignedRoom.room_type_id === requiredRoomTypeId) continue;

      const newRoom = roomsByType.getNext(requiredRoomTypeId);
      if (!newRoom) {
        if (skippedIds) {
          skippedIds.add(section.id);
        }
        continue;
      }

      if (tx) {
        // Update database if transaction is provided
        tx.coursesections.update({
          where: { id: section.id },
          data: { roomId: newRoom.id },
        });
      }
      section.room = newRoom; // Update in-memory reference
    }
  }

  private isContiguousHourPair(start: string, next: string): boolean {
    return toMinutes(next) - toMinutes(start) === 60;
  }

  private wouldExceedTwoConsecutiveIfAdded(
    existing: Set<string>,
    candidates: string[],
  ) {
    const tmp = new Set(existing);
    for (const c of candidates) tmp.add(c);
    // scan runs
    let run = 0;
    for (const t of TIME_SLOTS) {
      if (tmp.has(t)) {
        run += 1;
        if (run > 2) return true;
      } else {
        run = 0;
      }
    }
    return false;
  }

  private wouldExceedTwoConsecutive(existing: Set<string>, candidate: string) {
    const idx = TIME_INDEX.get(candidate);
    if (idx == null) return false;
    let count = 1;
    // walk left
    for (let i = idx - 1; i >= 0; i -= 1) {
      if (existing.has(TIME_SLOTS[i])) count += 1;
      else break;
    }
    // walk right
    for (let i = idx + 1; i < TIME_SLOTS.length; i += 1) {
      if (existing.has(TIME_SLOTS[i])) count += 1;
      else break;
    }
    return count > 2;
  }

  private async sortSectionsByPriority(
    sections: SectionWithDetails[],
  ): Promise<SectionWithDetails[]> {
    const chainLengths = new Map<number, number>();
    for (const section of sections) {
      if (!chainLengths.has(section.course.id)) {
        const chain = await this.getPrerequisiteChain(section.course.id);
        chainLengths.set(section.course.id, chain.size);
      }
    }

    // Sort: semester_order ASC, chain_length ASC, hours_per_week DESC
    sections.sort((a, b) => {
      return (
        a.course.semester_order - b.course.semester_order ||
        chainLengths.get(a.course.id)! - chainLengths.get(b.course.id)! ||
        (b.course.hours_per_week ?? 0) - (a.course.hours_per_week ?? 0)
      );
    });

    return sections;
  }

  private runMultipleSimulations(
    sections: SectionWithDetails[],
    allRooms: RoomWithType[],
  ): SimulationResult {
    const candidates: SimulationResult[] = [];
    const NUM_ATTEMPTS = 3;

    for (let seed = 0; seed < NUM_ATTEMPTS; seed++) {
      const simSkipped = new Set<number>();
      const simUnplaced: { sectionId: number; hoursUnplaced: number }[] = [];
      const simSchedules: PlannedSchedule[] = [];

      // Copy roomsByType for each sim (round-robin state)
      const simRoomsByType = new RoundRobinAllocator<RoomWithType>();
      for (const room of allRooms) {
        simRoomsByType.add(room.room_type_id, room);
      }

      // Fix rooms (deterministic per seed)
      this.fixSectionRooms(sections, simRoomsByType, null, simSkipped);

      // Occupancy trackers (reset per sim)
      const simTeacherDaySlots = new Map<number, Map<string, Set<string>>>();
      const simRoomDaySlots = new Map<number, Map<string, Set<string>>>();

      for (let idx = 0; idx < sections.length; idx++) {
        const section = sections[idx];

        if (simSkipped.has(section.id)) continue;

        const { placedSchedules, sessionsPlaced, unplacedHours } =
          this.placeSectionSessions(
            section,
            simTeacherDaySlots,
            simRoomDaySlots,
            idx,
            seed,
            simSchedules,
          );

        if (unplacedHours > 0) {
          simUnplaced.push({
            sectionId: section.id,
            hoursUnplaced: unplacedHours,
          });
        }
      }

      // Compute score
      const unplacedPenalty = simUnplaced.length * 1000;
      const score = -unplacedPenalty;

      candidates.push({
        schedules: simSchedules,
        skippedSectionIds: Array.from(simSkipped),
        unplaced: simUnplaced,
        score,
      });
    }

    // Pick best candidate
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0];
  }

  private placeSectionSessions(
    section: SectionWithDetails,
    simTeacherDaySlots: Map<number, Map<string, Set<string>>>,
    simRoomDaySlots: Map<number, Map<string, Set<string>>>,
    idx: number,
    seed: number,
    simSchedules: PlannedSchedule[],
  ): {
    placedSchedules: PlannedSchedule[];
    sessionsPlaced: number;
    unplacedHours: number;
  } {
    const sessionsNeeded = Math.max(1, section.course.hours_per_week ?? 1);
    let sessionsPlaced = 0;

    // Precompute rotated days and times
    const dayOffset = (idx + seed) % DAYS_OF_WEEK.length;
    const rotatedDays = [
      ...DAYS_OF_WEEK.slice(dayOffset),
      ...DAYS_OF_WEEK.slice(0, dayOffset),
    ];

    const specId = section.course.specializations.id ?? 0;
    const timeBaseOffset =
      (specId + section.sectionNum + seed) % TIME_SLOTS.length;
    const rotatedTimes = [
      ...TIME_SLOTS.slice(timeBaseOffset),
      ...TIME_SLOTS.slice(0, timeBaseOffset),
    ];

    // Precompute two-hour pairs once
    const twoHourPairs: Array<[string, string]> = [];
    for (let i = 0; i < rotatedTimes.length - 1; i++) {
      const startTime = rotatedTimes[i];
      const nextTime = rotatedTimes[i + 1];
      if (this.isContiguousHourPair(startTime, nextTime)) {
        twoHourPairs.push([startTime, nextTime]);
      }
    }

    // Local state tracking
    const placedPerDay = new Map<string, number>();
    const sectionDaySlots = new Map<string, Set<string>>();

    // Get references to frequently accessed maps
    const teacherId = section.teacherId;
    const roomId = section.room.id;

    let round = 0;
    let progressThisRound = true;

    // Helper function to get or create daily sets
    const getDailySet = <K>(
      map: Map<K, Map<string, Set<string>>>,
      key: K,
      day: string,
    ): Set<string> => {
      let dailySlots = map.get(key);
      if (!dailySlots) {
        dailySlots = new Map();
        map.set(key, dailySlots);
      }
      let dailySet = dailySlots.get(day);
      if (!dailySet) {
        dailySet = new Set();
        dailySlots.set(day, dailySet);
      }
      return dailySet;
    };

    // Helper function to check if we can place timeslots
    const canPlaceSlots = (
      times: string[],
      teacherDailySet: Set<string>,
      roomDailySet: Set<string>,
      sectionSlotsToday: Set<string>,
    ): boolean => {
      for (const time of times) {
        if (
          teacherDailySet.has(time) ||
          roomDailySet.has(time) ||
          sectionSlotsToday.has(time)
        ) {
          return false;
        }
      }
      return !this.wouldExceedTwoConsecutiveIfAdded(sectionSlotsToday, times);
    };

    // Helper function to place a session
    const placeSession = (
      day: string,
      startTime: string,
      duration: number,
      teacherDailySet: Set<string>,
      roomDailySet: Set<string>,
      sectionSlotsToday: Set<string>,
    ): void => {
      const [hour, minute] = startTime.split(':').map(Number);
      const endTime = `${String(hour + duration).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

      simSchedules.push({
        sectionId: section.id,
        day,
        startTime,
        endTime,
      });

      // Add all timeslots for this session
      const timesToAdd =
        duration === 2
          ? [startTime, rotatedTimes[TIME_INDEX.get(startTime)! + 1]]
          : [startTime];
      for (const time of timesToAdd) {
        teacherDailySet.add(time);
        roomDailySet.add(time);
        sectionSlotsToday.add(time);
      }

      // Update placed count
      const alreadyPlaced = placedPerDay.get(day) ?? 0;
      placedPerDay.set(day, alreadyPlaced + duration);
      sessionsPlaced += duration;
    };

    while (sessionsPlaced < sessionsNeeded && round < 10 && progressThisRound) {
      progressThisRound = false;
      const perDayCap = round === 0 ? 1 : round === 1 ? 2 : Infinity;

      for (const day of rotatedDays) {
        if (sessionsPlaced >= sessionsNeeded) break;

        const alreadyPlacedToday = placedPerDay.get(day) ?? 0;
        if (alreadyPlacedToday >= perDayCap) continue;

        // Get daily sets
        const teacherDailySet = getDailySet(simTeacherDaySlots, teacherId, day);
        if (teacherDailySet.size >= TEACHER_MAX_HOURS_PER_DAY) continue;

        const roomDailySet = getDailySet(simRoomDaySlots, roomId, day);
        const sectionSlotsToday = getDailySet(sectionDaySlots, section.id, day);

        let placed = false;

        // Try to place 2-hour session
        if (
          sessionsPlaced + 2 <= sessionsNeeded &&
          teacherDailySet.size <= TEACHER_MAX_HOURS_PER_DAY - 2 &&
          alreadyPlacedToday <= perDayCap - 2
        ) {
          for (const [startTime, nextTime] of twoHourPairs) {
            if (
              canPlaceSlots(
                [startTime, nextTime],
                teacherDailySet,
                roomDailySet,
                sectionSlotsToday,
              )
            ) {
              placeSession(
                day,
                startTime,
                2,
                teacherDailySet,
                roomDailySet,
                sectionSlotsToday,
              );
              placed = true;
              progressThisRound = true;
              break;
            }
          }
        }

        // Try to place 1-hour session
        if (!placed && sessionsPlaced < sessionsNeeded) {
          for (const startTime of rotatedTimes) {
            if (
              canPlaceSlots(
                [startTime],
                teacherDailySet,
                roomDailySet,
                sectionSlotsToday,
              )
            ) {
              placeSession(
                day,
                startTime,
                1,
                teacherDailySet,
                roomDailySet,
                sectionSlotsToday,
              );
              progressThisRound = true;
              break;
            }
          }
        }
      }
      round++;
    }

    return {
      placedSchedules: simSchedules,
      sessionsPlaced,
      unplacedHours: sessionsNeeded - sessionsPlaced,
    };
  }
}
