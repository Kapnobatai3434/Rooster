import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SchedulingService } from '../scheduling/scheduling.service';
import { ENROLLMENT_STATUSES } from '../common/constants/enrollment';
import { schedulesOverlap } from '../common/time-conflicts';

const MAX_COURSES_PER_SEMESTER = 5;
const COURSE_STATUS_PASSED = 'passed';

@Injectable()
export class EnrollmentService {
  constructor(
    private prisma: PrismaService,
    private schedulingService: SchedulingService,
  ) {}

  async enrollStudent(
    studentId: number,
    sectionId: number,
  ): Promise<{ success: boolean; message: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      const section = await tx.coursesections.findUnique({
        where: { id: sectionId },
        include: {
          course: true,
          enrollments: true,
          schedules: true,
          semester: true,
        },
      });

      if (!section) {
        return { success: false, message: 'Section not found' };
      }

      if (!section.semester.is_active) {
        return {
          success: false,
          message: 'Semester not active for enrollment',
        };
      }

      // Prevent enrolling in the same section again
      const existingSameSection = await tx.enrollments.findFirst({
        where: { studentId, sectionId },
      });
      if (existingSameSection) {
        return { success: false, message: 'Already enrolled in this section' };
      }

      // Prevent enrolling in another section of the same course in this semester
      const existingSameCourse = await tx.enrollments.findFirst({
        where: {
          studentId,
          status: {
            in: [ENROLLMENT_STATUSES.ENROLLED, ENROLLMENT_STATUSES.PENDING],
          },
          section: {
            courseId: section.courseId,
            semesterId: section.semesterId,
          },
        },
      });
      if (existingSameCourse) {
        return {
          success: false,
          message:
            'Already enrolled in another section of this course in this semester',
        };
      }

      if (section.enrollments.length >= section.capacity) {
        return { success: false, message: 'Section full' };
      }

      // Enforce max courses per semester
      const existingEnrollments = await tx.enrollments.findMany({
        where: {
          studentId,
          status: {
            in: [ENROLLMENT_STATUSES.ENROLLED, ENROLLMENT_STATUSES.PENDING],
          },
          section: { semesterId: section.semesterId },
        },
        include: {
          section: {
            include: { schedules: true },
          },
        },
      });

      if (existingEnrollments.length >= MAX_COURSES_PER_SEMESTER) {
        return {
          success: false,
          message: 'Maximum courses per semester exceeded',
        };
      }

      // Enforce no time conflicts
      if (this.hasTimeConflict(section.schedules ?? [], existingEnrollments)) {
        return {
          success: false,
          message: 'Time conflict with existing enrollment',
        };
      }

      // Prerequisite check
      const prereqOk = await this.checkPrerequisites(
        studentId,
        section.course.id,
      );
      if (!prereqOk) {
        return { success: false, message: 'Prerequisite not met' };
      }

      await tx.enrollments.create({
        data: { studentId, sectionId, status: ENROLLMENT_STATUSES.ENROLLED },
      });

      return { success: true, message: 'Enrolled successfully' };
    });
  }

  private async checkPrerequisites(
    studentId: number,
    courseId: number,
  ): Promise<boolean> {
    const passedHistory =
      await this.prisma.client.student_course_history.findMany({
        where: { student_id: studentId, status: COURSE_STATUS_PASSED },
        select: { course_id: true },
      });
    const passedSet = new Set(passedHistory.map((p) => p.course_id));

    const requiredPrereqs =
      await this.schedulingService.getPrerequisiteChain(courseId);

    for (const prereqId of requiredPrereqs) {
      if (!passedSet.has(prereqId)) {
        return false;
      }
    }

    return true;
  }

  private hasTimeConflict(
    newSchedules: { day: string; startTime: string; endTime: string }[],
    existingEnrollments: {
      section: {
        schedules: { day: string; startTime: string; endTime: string }[];
      };
    }[],
  ): boolean {
    for (const enrollment of existingEnrollments) {
      for (const existingSchedule of enrollment.section.schedules ?? []) {
        for (const newSchedule of newSchedules) {
          if (schedulesOverlap(existingSchedule, newSchedule)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  async unenrollStudent(
    studentId: number,
    sectionId: number,
  ): Promise<{ success: boolean; message: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      const enrollment = await tx.enrollments.findFirst({
        where: {
          studentId,
          sectionId,
          status: {
            in: [ENROLLMENT_STATUSES.ENROLLED, ENROLLMENT_STATUSES.PENDING],
          },
        },
        include: {
          section: {
            include: {
              semester: true,
            },
          },
        },
      });

      if (!enrollment) {
        return { success: false, message: 'Enrollment not found' };
      }

      if (!enrollment.section.semester.is_active) {
        return {
          success: false,
          message: 'Cannot unenroll from a past semester',
        };
      }

      await tx.enrollments.delete({
        where: { id: enrollment.id },
      });

      return { success: true, message: 'Unenrolled successfully' };
    });
  }
}
