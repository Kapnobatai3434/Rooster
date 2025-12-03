import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useAuth } from "~/auth/auth-context";
import { ApiError } from "~/lib/api-client";
import type { AvailableSection } from "./use-available-sections";

export type EnrollResponse = {
  success: boolean;
  message: string;
};

export function useEnroll(
  studentId: number | null | undefined,
  semesterId: number | undefined,
) {
  const { authedFetch } = useAuth();
  const queryClient = useQueryClient();

  const queryKey: QueryKey = [
    "student",
    "available-courses",
    studentId,
    semesterId,
  ];

  return useMutation<EnrollResponse, ApiError, number>({
    mutationFn: async (sectionId) => {
      if (!studentId) {
        throw new Error("Your user is not linked to a student record.");
      }

      return authedFetch<EnrollResponse>("/enrollment/enroll", {
        method: "POST",
        body: { studentId, sectionId },
      });
    },
    onSuccess: (res, sectionId) => {
      queryClient.setQueryData<AvailableSection[] | undefined>(
        queryKey,
        (prev) => {
          if (!prev) return prev;

          return prev.map((s) => {
            if (s.id !== sectionId) return s;

            // Preserve existing domain-specific messages
            if (res.message === "Already enrolled in this section") {
              return {
                ...s,
                enrollmentStatus: "ENROLLED",
              };
            }

            if (
              res.message ===
              "Already enrolled in another section of this course in this semester"
            ) {
              return {
                ...s,
                enrollmentStatus: "COURSE_ENROLLED",
              };
            }

            if (res.success) {
              return {
                ...s,
                capacityLeft: Math.max(0, s.capacityLeft - 1),
                enrollmentStatus: "ENROLLED",
              };
            }

            return s;
          });
        },
      );
    },
  });
}
