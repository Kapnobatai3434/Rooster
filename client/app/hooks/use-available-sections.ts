import { useQuery } from "@tanstack/react-query";
import { useAuth } from "~/auth/auth-context";

export type EnrollmentStatus = "PENDING" | "ENROLLED" | "COURSE_ENROLLED";

export type SectionSchedule = {
  id: number;
  day: string;
  startTime: string;
  endTime: string;
};

export type SectionRoom = {
  id: number;
  name: string;
  capacity?: number | null;
};

export type SectionTeacher = {
  id: number;
  firstName: string;
  lastName: string;
};

export type AvailableSection = {
  id: number;
  name: string;
  capacityLeft: number;
  course?: {
    id: number;
    code: string;
    credits?: number | string;
  };
  schedules?: SectionSchedule[];
  room?: SectionRoom | null;
  teacher?: SectionTeacher | null;
  enrollmentStatus?: EnrollmentStatus;
};

export function useAvailableSections(
  studentId: number | null | undefined,
  semesterId: number | undefined,
) {
  const { authedFetch } = useAuth();

  const enabled = !!studentId && !!semesterId;

  return useQuery<AvailableSection[]>({
    queryKey: ["student", "available-courses", studentId, semesterId],
    enabled,
    queryFn: async ({ signal }) => {
      const res = await authedFetch<{
        success: boolean;
        data: AvailableSection[];
      }>(`/student/courses/${studentId}?semesterId=${semesterId}` as const, {
        signal,
      });

      return res.data;
    },
  });
}
