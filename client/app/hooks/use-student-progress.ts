import { useQuery } from "@tanstack/react-query";
import { useAuth } from "~/auth/auth-context";

export type AcademicProgress = {
  student: {
    id: number;
    firstName: string;
    lastName: string;
    gradeLevel: number;
    expectedGraduationYear: number;
  };
  gpa: number;
  creditsEarned: number;
  creditsRequired: number;
  creditsRemaining: number;
  coursesTaken: number;
  coursesPassed: number;
  coursesFailed: number;
  coreCreditsEarned: number;
  electiveCreditsEarned: number;
  onTrackToGraduate: boolean;
  projectedGraduationYear: number;
  semestersRemaining: number;
  averageCreditsPerSemester: number;
};

export function useStudentProgress(studentId: number | null | undefined) {
  const { authedFetch } = useAuth();

  const enabled = !!studentId;

  return useQuery<AcademicProgress>({
    queryKey: ["student", "progress", studentId],
    enabled,
    queryFn: async ({ signal }) => {
      const res = await authedFetch<{
        success: boolean;
        data: AcademicProgress;
      }>(`/student/progress/${studentId}` as const, {
        signal,
      });

      return res.data;
    },
  });
}