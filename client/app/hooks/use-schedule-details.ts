import { useQuery } from "@tanstack/react-query";
import { useAuth } from "~/auth/auth-context";

export type ScheduleSlot = {
  id: number;
  day: string;
  startTime: string;
  endTime: string;
};

export type SectionDetails = {
  id: number;
  sectionNum: number;
  course: {
    id: number;
    code: string;
    name: string;
    type: string;
    specializationId: number;
  };
  teacher: {
    id: number;
    firstName: string;
    lastName: string;
  } | null;
  room: {
    id: number;
    name: string;
  } | null;
  schedules: ScheduleSlot[];
  enrollmentCount: number;
  capacity: number;
};

export type ScheduleDetailsResponse = {
  sections: SectionDetails[];
};

export function useScheduleDetails(semesterId: number | null | undefined) {
  const { authedFetch } = useAuth();

  const enabled = !!semesterId;

  return useQuery<ScheduleDetailsResponse>({
    queryKey: ["schedules", "details", semesterId],
    enabled,
    queryFn: async ({ signal }) => {
      const res = await authedFetch<{
        success: boolean;
        data: ScheduleDetailsResponse;
      }>(`/schedules/details/${semesterId}` as const, {
        signal,
      });

      return res.data;
    },
  });
}