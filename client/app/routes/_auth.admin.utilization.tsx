import type { Route } from "./+types/_auth.admin.utilization";
import { RequireRole } from "~/auth/auth-context";
import { ApiError } from "~/lib/api-client";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import {
  Table,
  TBody,
  TCell,
  THead,
  THeadCell,
  TRow,
} from "~/components/ui/table";
import { useActiveSemester } from "~/hooks/use-active-semester";
import { useUtilization } from "~/hooks/use-utilization";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Admin · Utilization" },
    {
      name: "description",
      content: "Room and teacher utilization for the active semester",
    },
  ];
}

export default function AdminUtilizationPage() {
  const {
    data: semester,
    isLoading: loadingSemester,
    error: semesterError,
  } = useActiveSemester();

  const {
    data,
    isLoading: loadingData,
    error: utilizationError,
  } = useUtilization(semester?.id);

  let friendlySemesterError: string | null = null;
  if (semesterError) {
    if (semesterError instanceof ApiError && semesterError.status === 404) {
      friendlySemesterError =
        "No active semester found. Configure one in the database.";
    } else {
      friendlySemesterError = "Unable to load utilization data.";
    }
  }

  let dataError: string | null = null;
  if (utilizationError) {
    dataError = "Unable to load utilization data.";
  }

  return (
    <RequireRole roles={["ADMIN"]}>
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Utilization</h1>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Room and teacher utilization for the active semester.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Active semester</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingSemester && (
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Loading active semester…
              </p>
            )}
            {!loadingSemester && friendlySemesterError && (
              <p className="text-sm text-red-600 dark:text-red-400">
                {friendlySemesterError}
              </p>
            )}
            {!loadingSemester && semester && (
              <p className="text-sm text-gray-700 dark:text-gray-200">
                {semester.name} {semester.year} (order in year:{" "}
                {semester.order_in_year})
              </p>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Rooms utilization</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingData && (
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  Loading utilization…
                </p>
              )}
              {dataError && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  {dataError}
                </p>
              )}
              {data &&
                data.rooms.length === 0 &&
                !loadingData &&
                !dataError && (
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    No room utilization data for this semester.
                  </p>
                )}
              {data && data.rooms.length > 0 && (
                <Table>
                  <THead>
                    <TRow>
                      <THeadCell>Name</THeadCell>
                      <THeadCell>Slots used</THeadCell>
                      <THeadCell>Total slots</THeadCell>
                      <THeadCell>Utilization</THeadCell>
                    </TRow>
                  </THead>
                  <TBody>
                    {data.rooms.map((room) => (
                      <TRow key={room.id}>
                        <TCell>{room.name}</TCell>
                        <TCell>{room.slotsUsed}</TCell>
                        <TCell>{room.totalSlotsPerWeek}</TCell>
                        <TCell>
                          <UtilizationBar value={room.utilization} />
                        </TCell>
                      </TRow>
                    ))}
                  </TBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Teachers utilization</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingData && (
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  Loading utilization…
                </p>
              )}
              {dataError && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  {dataError}
                </p>
              )}
              {data &&
                data.teachers.length === 0 &&
                !loadingData &&
                !dataError && (
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    No teacher utilization data for this semester.
                  </p>
                )}
              {data && data.teachers.length > 0 && (
                <Table>
                  <THead>
                    <TRow>
                      <THeadCell>Name</THeadCell>
                      <THeadCell>Slots used</THeadCell>
                      <THeadCell>Total slots</THeadCell>
                      <THeadCell>Utilization</THeadCell>
                    </TRow>
                  </THead>
                  <TBody>
                    {data.teachers.map((teacher) => (
                      <TRow key={teacher.id}>
                        <TCell>{teacher.name}</TCell>
                        <TCell>{teacher.slotsUsed}</TCell>
                        <TCell>{teacher.totalSlotsPerWeek}</TCell>
                        <TCell>
                          <UtilizationBar value={teacher.utilization} />
                        </TCell>
                      </TRow>
                    ))}
                  </TBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </RequireRole>
  );
}

function UtilizationBar({ value }: { value: number }) {
  const percentage = Math.round(value * 100);
  const clamped = Math.min(100, Math.max(0, percentage));

  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-full rounded-full bg-gray-200 dark:bg-gray-800">
        <div
          className="h-2 rounded-full bg-blue-600 dark:bg-blue-500"
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="w-12 text-right text-xs text-gray-700 dark:text-gray-200">
        {clamped}%
      </span>
    </div>
  );
}
