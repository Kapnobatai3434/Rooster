import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SchedulingService } from '../scheduling/scheduling.service';
import { ENROLLMENT_STATUSES } from '../common/constants/enrollment';
import { schedulesOverlap, type ScheduleSlot } from '../common/time-conflicts';
import type { AvailableSectionDto } from './dto/available-section.dto';
import type { AcademicProgressDto } from './dto/academic-progress.dto';

const CREDITS_REQUIRED_FOR_GRADUATION = 30;
const PASS_GRADE_POINTS = 4.0;
const FAIL_GRADE_POINTS = 0.0;

@Injectable()
export class StudentService {
  constructor(
    private prisma: PrismaService,
    private schedulingService: SchedulingService,
  ) {}

  /**
   * Returns sections a student can take in a semester, filtering by:
   * 1) capacity (ENROLLED/PENDING count vs capacity),
   * 2) prerequisites (full chain must be passed),
   * 3) time conflicts (against ENROLLED/PENDING sections in same semester).
   * Mirrors EnrollmentService semantics to avoid drift.
   */
  async getAvailableCourses(
    studentId: number,
    semesterId: number,
  ): Promise<AvailableSectionDto[]> {
    const passed = await this.prisma.client.student_course_history.findMany({
      where: { student_id: studentId, status: 'passed' },
      select: { course_id: true },
    });
    const passedSet = new Set(passed.map((p) => p.course_id));

    const sections = await this.prisma.client.coursesections.findMany({
      where: { semesterId },
      include: {
        course: { select: { id: true, name: true } },
        teacher: { select: { id: true, first_name: true, last_name: true } },
        enrollments: { select: { studentId: true, status: true } },
        schedules: true,
        room: { select: { id: true, name: true } },
      },
    });

    // Precompute prerequisite chains per course for this semester's sections.
    const uniqueCourseIds = Array.from(
      new Set(sections.map((s) => s.course.id)),
    );
    const chains = await Promise.all(
      uniqueCourseIds.map(
        async (id) =>
          [id, await this.schedulingService.getPrerequisiteChain(id)] as const,
      ),
    );
    const prereqByCourseId = new Map<number, Set<number>>(chains);

    // Current ENROLLED sections for this student in the same semester,
    // with schedules loaded so we can detect time conflicts.
    const existingEnrollments = await this.prisma.client.enrollments.findMany({
      where: {
        studentId,
        status: {
          in: [ENROLLMENT_STATUSES.ENROLLED, ENROLLMENT_STATUSES.PENDING],
        },
        section: { semesterId },
      },
      select: {
        sectionId: true,
        section: { select: { schedules: true } },
      },
    });

    // Sections the student is already enrolled in (to keep even if TBA)
    const enrolledSet = new Set(
      existingEnrollments
        .filter((e) => e.sectionId != null)
        .map((e) => e.sectionId),
    );

    const eligibleSections = sections.filter((section) => {
      const activeEnrollmentCount = this.countActiveEnrollments(
        section.enrollments.map((e) => e.status as string),
      );
      if (activeEnrollmentCount >= section.capacity) return false;

      // Prerequisite chain must be satisfied.
      const chain =
        prereqByCourseId.get(section.course.id) ?? new Set<number>();
      if (!this.meetsPrerequisites(passedSet, chain)) return false;

      // If this section has no scheduled slots (TBA), hide it unless the student is already enrolled in it.
      const hasSchedule = (section.schedules ?? []).length > 0;
      if (!hasSchedule && !enrolledSet.has(section.id)) return false;

      // Hide sections that would conflict in time with any existing ENROLLED/PENDING section in this semester.
      if (
        this.hasTimeConflict(
          section.id,
          section.schedules ?? [],
          existingEnrollments,
        )
      )
        return false;

      return true;
    });

    return eligibleSections.map<AvailableSectionDto>((s) => {
      const activeEnrollmentCount = this.countActiveEnrollments(
        s.enrollments.map((e) => e.status as string),
      );
      const enrollmentStatus =
        (s.enrollments.find((e) => e.studentId === studentId)
          ?.status as AvailableSectionDto['enrollmentStatus']) ??
        ENROLLMENT_STATUSES.PENDING;

      return {
        id: s.id,
        name: s.course.name,
        capacityLeft: s.capacity - activeEnrollmentCount,
        schedules: s.schedules as ScheduleSlot[],
        room: s.room ?? null,
        teacher: s.teacher ?? null,
        enrollmentStatus,
      };
    });
  }
  private countActiveEnrollments(statuses: string[]): number {
    return statuses.filter((s) =>
      [ENROLLMENT_STATUSES.ENROLLED, ENROLLMENT_STATUSES.PENDING].includes(
        s as any,
      ),
    ).length;
  }

  private meetsPrerequisites(
    passedSet: Set<number>,
    chain: Set<number>,
  ): boolean {
    for (const prereqId of chain) if (!passedSet.has(prereqId)) return false;
    return true;
  }

  private hasTimeConflict(
    candidateSectionId: number,
    newSchedules: ScheduleSlot[],
    existing: { sectionId: number; section: { schedules: ScheduleSlot[] } }[],
  ): boolean {
    for (const e of existing) {
      if (e.sectionId === candidateSectionId) continue; // keep already-enrolled section visible
      for (const a of e.section.schedules ?? []) {
        for (const b of newSchedules ?? []) {
          if (schedulesOverlap(a, b)) return true;
        }
      }
    }
    return false;
  }

  async getAcademicProgress(studentId: number): Promise<AcademicProgressDto> {
    const student = await this.prisma.client.students.findUnique({
      where: { id: studentId },
    });

    if (!student) {
      throw new NotFoundException('Student not found');
    }

    const courseHistory =
      await this.prisma.client.student_course_history.findMany({
        where: { student_id: studentId },
        include: {
          courses: {
            select: {
              id: true,
              code: true,
              name: true,
              credits: true,
              course_type: true,
            },
          },
          semesters: {
            select: {
              id: true,
              name: true,
              year: true,
              order_in_year: true,
            },
          },
        },
      });

    let creditsEarned = 0;
    let creditsAttempted = 0;
    let coreCreditsEarned = 0;
    let electiveCreditsEarned = 0;
    let coursesPassed = 0;
    let coursesFailed = 0;
    let totalGradePoints = 0;

    for (const record of courseHistory) {
      const credits = Number(record.courses.credits);
      creditsAttempted += credits;

      if (record.status === 'passed') {
        coursesPassed++;
        creditsEarned += credits;
        totalGradePoints += credits * PASS_GRADE_POINTS;

        if (record.courses.course_type === 'core') {
          coreCreditsEarned += credits;
        } else {
          electiveCreditsEarned += credits;
        }
      } else {
        coursesFailed++;
        totalGradePoints += credits * FAIL_GRADE_POINTS;
      }
    }

    const gpa =
      creditsAttempted > 0
        ? Math.round((totalGradePoints / creditsAttempted) * 100) / 100
        : 0;

    const creditsRemaining = Math.max(
      0,
      CREDITS_REQUIRED_FOR_GRADUATION - creditsEarned,
    );

    const currentYear = new Date().getFullYear();
    const expectedGradYear =
      student.expected_graduation_year ?? currentYear + 4;
    const yearsRemaining = Math.max(0, expectedGradYear - currentYear);
    const semestersRemaining = yearsRemaining * 2;

    const averageCreditsPerSemester =
      courseHistory.length > 0
        ? creditsEarned / new Set(courseHistory.map((h) => h.semester_id)).size
        : 0;

    const projectedSemestersToComplete =
      averageCreditsPerSemester > 0
        ? Math.ceil(creditsRemaining / averageCreditsPerSemester)
        : semestersRemaining;

    const onTrackToGraduate =
      creditsRemaining === 0 ||
      projectedSemestersToComplete <= semestersRemaining;

    return {
      student: {
        id: student.id,
        firstName: student.first_name,
        lastName: student.last_name,
        gradeLevel: student.grade_level,
        expectedGraduationYear: expectedGradYear,
      },
      gpa,
      creditsEarned,
      creditsRequired: CREDITS_REQUIRED_FOR_GRADUATION,
      creditsRemaining,
      coursesTaken: courseHistory.length,
      coursesPassed,
      coursesFailed,
      coreCreditsEarned,
      electiveCreditsEarned,
      onTrackToGraduate,
      projectedGraduationYear:
        currentYear + Math.ceil(projectedSemestersToComplete / 2),
      semestersRemaining: projectedSemestersToComplete,
      averageCreditsPerSemester:
        Math.round(averageCreditsPerSemester * 100) / 100,
    };
  }
}
