import { Prisma } from '../../../prisma/generated/client';

export type PlannedSchedule = {
  sectionId: number;
  day: string;
  startTime: string;
  endTime: string;
};

export type SectionWithDetails = Prisma.coursesectionsGetPayload<{
  include: {
    course: {
      include: {
        specializations: true;
      };
    };
    teacher: true;
    room: {
      include: {
        room_types: true;
      };
    };
    semester: true;
  };
}>;

export type RoomWithType = Prisma.classroomsGetPayload<{
  include: { room_types: true };
}>;

export type SimulationResult = {
  schedules: PlannedSchedule[];
  skippedSectionIds: number[];
  unplaced: { sectionId: number; hoursUnplaced: number }[];
  score: number;
};
