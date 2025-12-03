import { useQuery } from "@tanstack/react-query";
import { useAuth } from "~/auth/auth-context";
import type { Semester } from "./use-active-semester";

export type UtilizationEntry = {
  id: number;
  name: string;
  slotsUsed: number;
  totalSlotsPerWeek: number;
  utilization: number;
};

export type UtilizationResponse = {
  rooms: UtilizationEntry[];
  teachers: UtilizationEntry[];
};

export function useUtilization(semesterId: Semester["id"] | undefined) {
  const { authedFetch } = useAuth();

  return useQuery<UtilizationResponse>({
    queryKey: ["schedules", "utilization", semesterId],
    enabled: !!semesterId,
    queryFn: ({ signal }) =>
      authedFetch<UtilizationResponse>(
        `/schedules/utilization/${semesterId}`,
        { signal },
      ),
  });
}
