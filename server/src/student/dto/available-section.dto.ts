import type { ScheduleSlot } from '../../common/time-conflicts';
import type { EnrollmentStatus } from '../../common/constants/enrollment';

export interface AvailableSectionDto {
  id: number;
  name: string;
  capacityLeft: number;
  schedules: ScheduleSlot[];
  room: { id: number; name: string } | null;
  teacher: { id: number; first_name: string; last_name: string } | null;
  enrollmentStatus: EnrollmentStatus;
}
