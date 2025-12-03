import { useMutation } from "@tanstack/react-query";
import { useAuth } from "~/auth/auth-context";
import { ApiError } from "~/lib/api-client";
import type { Semester } from "./use-active-semester";

export type GenerateScheduleResult = {
  schedules: unknown[];
};

export type GenerateScheduleResponse = {
  success: boolean;
  data: GenerateScheduleResult;
};

export function useGenerateSchedule(semesterId: Semester["id"] | undefined) {
  const { authedFetch } = useAuth();

  return useMutation<GenerateScheduleResponse, ApiError, void>({
    mutationFn: () => {
      if (!semesterId) {
        throw new Error("Cannot generate schedule without a semesterId");
      }

      return authedFetch<GenerateScheduleResponse>("/schedules/generate", {
        method: "POST",
        body: { semesterId },
      });
    },
  });
}
