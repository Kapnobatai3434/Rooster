import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useAuth } from "~/auth/auth-context";
import { ApiError } from "~/lib/api-client";
import type { AvailableSection } from "./use-available-sections";

export type UnenrollResponse = {
  success: boolean;
  message: string;
};

export function useUnenroll(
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

  return useMutation<UnenrollResponse, ApiError, number>({
    mutationFn: async (sectionId) => {
      if (!studentId) {
        throw new Error("Your user is not linked to a student record.");
      }

      return authedFetch<UnenrollResponse>("/enrollment/unenroll", {
        method: "DELETE",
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

            if (res.success) {
              return {
                ...s,
                capacityLeft: s.capacityLeft + 1,
                enrollmentStatus: "AVAILABLE" as const,
              };
            }

            return s;
          });
        },
      );
    },
  });
}