import type { Route } from "./+types/_auth.admin.schedules";
import { useState } from "react";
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
import { Button } from "~/components/ui/button";
import { useActiveSemester } from "~/hooks/use-active-semester";
import { useGenerateSchedule } from "~/hooks/use-generate-schedule";
import { useSemesters } from "~/hooks/use-semesters";
import {
  useScheduleDetails,
  type SectionDetails,
} from "~/hooks/use-schedule-details";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Admin · Generate schedule" },
    { name: "description", content: "Generate master schedule for a semester" },
  ];
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;
const TIME_SLOTS = [
  "09:00",
  "10:00",
  "11:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
] as const;

const SPECIALIZATION_COLORS: Record<number, string> = {
  1: "bg-blue-100 dark:bg-blue-900/30 border-blue-300 dark:border-blue-700",
  2: "bg-green-100 dark:bg-green-900/30 border-green-300 dark:border-green-700",
  3: "bg-purple-100 dark:bg-purple-900/30 border-purple-300 dark:border-purple-700",
  4: "bg-amber-100 dark:bg-amber-900/30 border-amber-300 dark:border-amber-700",
  5: "bg-rose-100 dark:bg-rose-900/30 border-rose-300 dark:border-rose-700",
  6: "bg-cyan-100 dark:bg-cyan-900/30 border-cyan-300 dark:border-cyan-700",
  7: "bg-orange-100 dark:bg-orange-900/30 border-orange-300 dark:border-orange-700",
  8: "bg-pink-100 dark:bg-pink-900/30 border-pink-300 dark:border-pink-700",
  9: "bg-indigo-100 dark:bg-indigo-900/30 border-indigo-300 dark:border-indigo-700",
};

type CalendarCell = {
  section: SectionDetails;
  teacherName: string;
  roomName: string;
};

export default function AdminSchedulesPage() {
  const [selectedSemesterId, setSelectedSemesterId] = useState<number | null>(
    null
  );
  const [filterTeacher, setFilterTeacher] = useState<string>("");
  const [filterRoom, setFilterRoom] = useState<string>("");

  const {
    data: semester,
    isLoading: loadingSemester,
    error: semesterError,
  } = useActiveSemester();

  const { data: semesters } = useSemesters();

  const effectiveSemesterId = selectedSemesterId ?? semester?.id ?? null;

  const {
    mutate: generateSchedule,
    data: generateResponse,
    isPending: generating,
    error: generateError,
  } = useGenerateSchedule(effectiveSemesterId ?? undefined);

  const {
    data: scheduleDetails,
    isLoading: loadingDetails,
  } = useScheduleDetails(effectiveSemesterId);

  const result = generateResponse?.data ?? null;
  const sections = scheduleDetails?.sections ?? [];

  // Build calendar data structure
  const calendar = new Map<string, CalendarCell[]>();
  const teachers = new Set<string>();
  const rooms = new Set<string>();

  for (const section of sections) {
    const teacherName = section.teacher
      ? `${section.teacher.firstName} ${section.teacher.lastName}`
      : "TBA";
    const roomName = section.room?.name ?? "TBA";

    teachers.add(teacherName);
    rooms.add(roomName);

    // Apply filters
    if (filterTeacher && teacherName !== filterTeacher) continue;
    if (filterRoom && roomName !== filterRoom) continue;

    for (const slot of section.schedules) {
      const key = `${slot.day}-${slot.startTime.slice(0, 5)}`;
      const existing = calendar.get(key) ?? [];
      existing.push({ section, teacherName, roomName });
      calendar.set(key, existing);
    }
  }

  let friendlySemesterError: string | null = null;
  if (semesterError) {
    if (semesterError instanceof ApiError && semesterError.status === 404) {
      friendlySemesterError =
        "No active semester found. Configure one in the database.";
    } else {
      friendlySemesterError = "Unable to load active semester.";
    }
  }

  let friendlyGenerateError: string | null = null;
  if (generateError) {
    if (generateError instanceof ApiError) {
      friendlyGenerateError =
        generateError.message || "Failed to generate schedule.";
    } else {
      friendlyGenerateError = "Failed to generate schedule.";
    }
  }

  const totalSections = sections.length;
  const scheduledSections = sections.filter((s) => s.schedules.length > 0).length;
  const totalSlots = sections.reduce((acc, s) => acc + s.schedules.length, 0);

  return (
    <RequireRole roles={["ADMIN"]}>
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Master Schedule
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Generate and view the master schedule for any semester.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Semester</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadingSemester && (
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Loading semesters…
              </p>
            )}
            {!loadingSemester && friendlySemesterError && (
              <p className="text-sm text-red-600 dark:text-red-400">
                {friendlySemesterError}
              </p>
            )}
            {semesters && semesters.length > 0 && (
              <div className="flex flex-wrap items-end gap-4">
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Select semester
                  </label>
                  <select
                    className="w-full rounded-md border border-gray-300 bg-white px-2 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-50"
                    value={effectiveSemesterId ?? ""}
                    onChange={(e) => {
                      const value = e.target.value;
                      setSelectedSemesterId(value ? Number(value) : null);
                    }}
                  >
                    <option value="">Select a semester…</option>
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.year}
                        {s.is_active ? " (active)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  onClick={() => generateSchedule()}
                  disabled={generating || !effectiveSemesterId}
                >
                  {generating ? "Generating…" : "Generate Schedule"}
                </Button>
              </div>
            )}
            {friendlyGenerateError && (
              <p className="text-sm text-red-600 dark:text-red-400">
                {friendlyGenerateError}
              </p>
            )}
          </CardContent>
        </Card>

        {effectiveSemesterId && (
          <Card>
            <CardHeader>
              <CardTitle>Schedule Summary</CardTitle>
            </CardHeader>
            <CardContent>
              {loadingDetails ? (
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  Loading schedule details…
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                      Total Sections
                    </p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-gray-50">
                      {totalSections}
                    </p>
                  </div>
                  <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                      Scheduled Sections
                    </p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-gray-50">
                      {scheduledSections}
                    </p>
                  </div>
                  <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                      Total Time Slots
                    </p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-gray-50">
                      {totalSlots}
                    </p>
                  </div>
                </div>
              )}
              {result && (
                <p className="mt-3 text-sm text-emerald-600 dark:text-emerald-400">
                  Last generation: {result.schedules.length} schedule slots created
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {effectiveSemesterId && sections.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Weekly Calendar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-4">
                <div className="min-w-[150px]">
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Filter by Teacher
                  </label>
                  <select
                    className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-50"
                    value={filterTeacher}
                    onChange={(e) => setFilterTeacher(e.target.value)}
                  >
                    <option value="">All Teachers</option>
                    {Array.from(teachers)
                      .sort()
                      .map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="min-w-[150px]">
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Filter by Room
                  </label>
                  <select
                    className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-50"
                    value={filterRoom}
                    onChange={(e) => setFilterRoom(e.target.value)}
                  >
                    <option value="">All Rooms</option>
                    {Array.from(rooms)
                      .sort()
                      .map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                  </select>
                </div>
                {(filterTeacher || filterRoom) && (
                  <div className="flex items-end">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setFilterTeacher("");
                        setFilterRoom("");
                      }}
                    >
                      Clear Filters
                    </Button>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <Table>
                  <THead>
                    <TRow>
                      <THeadCell className="w-16"></THeadCell>
                      {DAYS.map((day) => (
                        <THeadCell key={day} className="min-w-[140px]">
                          {day}
                        </THeadCell>
                      ))}
                    </TRow>
                  </THead>
                  <TBody>
                    {TIME_SLOTS.map((time) => (
                      <TRow key={time}>
                        <TCell className="whitespace-nowrap text-xs font-medium text-gray-600 dark:text-gray-300 align-top">
                          {time}
                        </TCell>
                        {DAYS.map((day) => {
                          const key = `${day}-${time}`;
                          const cells = calendar.get(key) ?? [];

                          return (
                            <TCell
                              key={day}
                              className="align-top p-1 min-w-[140px]"
                            >
                              <div className="space-y-1">
                                {cells.map((cell, idx) => {
                                  const specId =
                                    cell.section.course.specializationId;
                                  const colorClass =
                                    SPECIALIZATION_COLORS[specId] ??
                                    "bg-gray-100 dark:bg-gray-800 border-gray-300 dark:border-gray-600";

                                  return (
                                    <div
                                      key={`${cell.section.id}-${idx}`}
                                      className={`rounded border p-1.5 text-xs ${colorClass}`}
                                    >
                                      <div className="font-medium text-gray-900 dark:text-gray-100">
                                        {cell.section.course.code}
                                      </div>
                                      <div className="text-gray-600 dark:text-gray-300 truncate">
                                        {cell.section.course.name}
                                      </div>
                                      <div className="text-gray-500 dark:text-gray-400">
                                        {cell.teacherName}
                                      </div>
                                      <div className="text-gray-500 dark:text-gray-400">
                                        {cell.roomName}
                                      </div>
                                      <div className="text-gray-400 dark:text-gray-500">
                                        {cell.section.enrollmentCount}/
                                        {cell.section.capacity} enrolled
                                      </div>
                                    </div>
                                  );
                                })}
                                {cells.length === 0 && (
                                  <span className="text-xs text-gray-300 dark:text-gray-600">
                                    —
                                  </span>
                                )}
                              </div>
                            </TCell>
                          );
                        })}
                      </TRow>
                    ))}
                  </TBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </RequireRole>
  );
}
