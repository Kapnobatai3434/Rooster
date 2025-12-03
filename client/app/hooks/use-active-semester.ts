import { useQuery } from "@tanstack/react-query";
import { useAuth } from "~/auth/auth-context";
import { ApiError } from "~/lib/api-client";

export type Semester = {
  id: number;
  name: string;
  year: number;
  order_in_year: number;
  is_active: boolean | null;
};

export function useActiveSemester() {
  const { authedFetch } = useAuth();

  return useQuery<Semester, ApiError>({
    queryKey: ["semesters", "active"],
    queryFn: ({ signal }) => authedFetch<Semester>("/semesters/active", { signal }),
    retry(failureCount, error) {
      // Do not retry when there is simply no active semester configured (404)
      if (error instanceof ApiError && error.status === 404) {
        return false;
      }
      return failureCount < 3;
    },
  });
}
