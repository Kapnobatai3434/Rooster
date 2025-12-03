import { useQuery } from "@tanstack/react-query";
import { useAuth } from "~/auth/auth-context";
import type { Semester } from "./use-active-semester";
import { ApiError } from "~/lib/api-client";

export function useSemesters() {
  const { authedFetch } = useAuth();

  return useQuery<Semester[], ApiError>({
    queryKey: ["semesters", "all"],
    queryFn: ({ signal }) => authedFetch<Semester[]>("/semesters", { signal }),
  });
}
