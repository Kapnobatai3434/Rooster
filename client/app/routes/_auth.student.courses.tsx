import type { Route } from "./+types/_auth.student.courses";
import { useState } from "react";
import { RequireRole, useAuth } from "~/auth/auth-context";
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
import { useAvailableSections } from "~/hooks/use-available-sections";
import { useEnroll } from "~/hooks/use-enroll";
import { useUnenroll } from "~/hooks/use-unenroll";
import { useSemesters } from "~/hooks/use-semesters";
import { useStudentProgress } from "~/hooks/use-student-progress";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Student · Available courses" },
    {
      name: "description",
      content: "Browse and enroll into available course sections",
    },
  ];
}

export default function StudentCoursesPage() {
  const { user } = useAuth();

  const [enrollingId, setEnrollingId] = useState<number | null>(null);
  const [unenrollingId, setUnenrollingId] = useState<number | null>(null);
  const [enrollMessage, setEnrollMessage] = useState<string | null>(null);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [selectedSemesterId, setSelectedSemesterId] = useState<number | null>(
    null,
  );

  const {
    data: semester,
    isLoading: loadingSemester,
    error: semesterError,
  } = useActiveSemester();

  const { data: semesters, isLoading: loadingSemestersList } = useSemesters();

  const effectiveSemesterId = selectedSemesterId ?? semester?.id ?? null;

  const {
    data: sectionsData,
    isLoading: loadingSections,
    error: sectionsError,
  } = useAvailableSections(
    user?.studentId ?? null,
    effectiveSemesterId ?? undefined,
  );

  const sections = sectionsData ?? [];
  const enrolledSections = sections.filter(
    (s) => s.enrollmentStatus === "ENROLLED",
  );
  const otherSections = sections.filter(
    (s) => s.enrollmentStatus !== "ENROLLED",
  );
  const enrolledCount = enrolledSections.length;
  const maxCoursesPerSemester = 5;

  const timetableDays = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;
  const timetableTimes = [
    "09:00",
    "10:00",
    "11:00",
    "13:00",
    "14:00",
    "15:00",
    "16:00",
  ] as const;

  const { mutateAsync: enrollMutation } = useEnroll(
    user?.studentId ?? null,
    semester?.id,
  );

  const { mutateAsync: unenrollMutation } = useUnenroll(
    user?.studentId ?? null,
    semester?.id,
  );

  const { data: progress, isLoading: loadingProgress } = useStudentProgress(
    user?.studentId,
  );

  let friendlySemesterError: string | null = null;
  if (semesterError) {
    if (semesterError instanceof ApiError && semesterError.status === 404) {
      friendlySemesterError =
        "No active semester found. Contact administrator for setting up one.";
    } else {
      friendlySemesterError = "Unable to load active semester.";
    }
  }

  let friendlySectionsError: string | null = null;
  if (sectionsError) {
    friendlySectionsError = "Unable to load available courses.";
  }

  async function handleEnroll(sectionId: number) {
    if (!user?.studentId) {
      setEnrollError("Your user is not linked to a student record.");
      return;
    }

    setEnrollMessage(null);
    setEnrollError(null);
    setEnrollingId(sectionId);

    try {
      const res = await enrollMutation(sectionId);

      if (res.success) {
        setEnrollMessage(res.message);
      } else if (
        res.message === "Already enrolled in this section" ||
        res.message ===
          "Already enrolled in another section of this course in this semester"
      ) {
        setEnrollMessage(res.message);
      } else {
        setEnrollError(res.message || "Unable to enroll.");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        const msg = err.message || "Unable to enroll.";
        if (
          msg === "Already enrolled in this section" ||
          msg ===
            "Already enrolled in another section of this course in this semester"
        ) {
          setEnrollMessage(msg);
        } else {
          setEnrollError(msg);
        }
      } else {
        setEnrollError("Unable to enroll.");
      }
    } finally {
      setEnrollingId(null);
    }
  }

  async function handleUnenroll(sectionId: number) {
    if (!user?.studentId) {
      setEnrollError("Your user is not linked to a student record.");
      return;
    }

    setEnrollMessage(null);
    setEnrollError(null);
    setUnenrollingId(sectionId);

    try {
      const res = await unenrollMutation(sectionId);

      if (res.success) {
        setEnrollMessage(res.message);
      } else {
        setEnrollError(res.message || "Unable to unenroll.");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setEnrollError(err.message || "Unable to unenroll.");
      } else {
        setEnrollError("Unable to unenroll.");
      }
    } finally {
      setUnenrollingId(null);
    }
  }

  function formatSchedule(s: {
    schedules?: { day: string; startTime: string; endTime: string }[];
  }) {
    const schedules = s.schedules ?? [];

    if (!schedules.length) return "TBA";

    return schedules
      .map(
        (slot) =>
          `${slot.day}: ${slot.startTime.slice(0, 5)} – ${slot.endTime.slice(0, 5)}`,
      )
      .join(", ");
  }

  function formatRoom(s: { room?: { name: string } | null }) {
    return s.room?.name ?? "TBA";
  }

  function formatTeacher(s: {
    teacher?: { first_name: string; last_name: string } | null;
  }) {
    if (!s.teacher) return "TBA";
    return `${s.teacher.first_name} ${s.teacher.last_name}`;
  }

  const timetable = new Map<
    string,
    {
      sectionId: number;
      courseName: string;
      courseCode?: string;
      creditsLabel?: string;
      teacherName: string;
      roomName: string;
    }
  >();

  for (const section of enrolledSections) {
    const teacherName = formatTeacher(section);
    const roomName = formatRoom(section);
    const courseCode = section.course?.code;
    const rawCredits = section.course?.credits;
    const creditsLabel =
      rawCredits !== undefined && rawCredits !== null
        ? `${rawCredits} credit${String(rawCredits) === "1" ? "" : "s"}`
        : undefined;

    for (const slot of section.schedules ?? []) {
      const timeKey = slot.startTime.slice(0, 5);
      const key = `${slot.day}-${timeKey}`;

      if (!timetable.has(key)) {
        timetable.set(key, {
          sectionId: section.id,
          courseName: section.name,
          courseCode,
          creditsLabel,
          teacherName,
          roomName,
        });
      }
    }
  }

  return (
    <RequireRole roles={["STUDENT"]}>
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Your courses this semester
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            See where you are already enrolled and which other sections are
            still available.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Academic Progress</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingProgress && (
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Loading academic progress...
              </p>
            )}
            {progress && (
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-4">
                  <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                      GPA
                    </p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-gray-50">
                      {progress.gpa.toFixed(2)}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      out of 4.00
                    </p>
                  </div>
                  <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                      Credits Earned
                    </p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-gray-50">
                      {progress.creditsEarned}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      of {progress.creditsRequired} required
                    </p>
                  </div>
                  <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                      Courses Passed
                    </p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-gray-50">
                      {progress.coursesPassed}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {progress.coursesFailed} failed
                    </p>
                  </div>
                  <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                      Graduation Status
                    </p>
                    <p
                      className={`text-lg font-bold ${
                        progress.onTrackToGraduate
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {progress.onTrackToGraduate ? "On Track" : "At Risk"}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Expected {progress.projectedGraduationYear}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600 dark:text-gray-300">
                      Progress toward graduation
                    </span>
                    <span className="font-medium text-gray-900 dark:text-gray-50">
                      {Math.round(
                        (progress.creditsEarned / progress.creditsRequired) *
                          100,
                      )}
                      %
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          (progress.creditsEarned / progress.creditsRequired) *
                            100,
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400">
                    <span>Core: {progress.coreCreditsEarned} credits</span>
                    <span>
                      Electives: {progress.electiveCreditsEarned} credits
                    </span>
                    <span>Remaining: {progress.creditsRemaining} credits</span>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Semester</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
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
            {semesters && semesters.length > 0 && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Choose semester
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
                      {s.name} {s.year} (order {s.order_in_year})
                      {s.is_active ? " · active" : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {!loadingSemester && semester && (
              <p className="text-sm text-gray-700 dark:text-gray-200">
                You are enrolled in{" "}
                <span className="font-semibold">{enrolledCount}</span> of
                <span className="font-semibold">
                  {" "}
                  {maxCoursesPerSemester}
                </span>{" "}
                allowed courses in the selected semester.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your enrolled sections</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loadingSections && (
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Loading sections…
              </p>
            )}
            {friendlySectionsError && (
              <p className="text-sm text-red-600 dark:text-red-400">
                {friendlySectionsError}
              </p>
            )}
            {!loadingSections &&
              !sectionsError &&
              enrolledSections.length === 0 && (
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  You are not enrolled in any sections yet for this semester.
                </p>
              )}
            {enrolledSections.length > 0 && (
              <Table>
                <THead>
                  <TRow>
                    <THeadCell>Course</THeadCell>
                    <THeadCell>Teacher</THeadCell>
                    <THeadCell>Schedule</THeadCell>
                    <THeadCell>Room</THeadCell>
                    <THeadCell>Status</THeadCell>
                    <THeadCell></THeadCell>
                  </TRow>
                </THead>
                <TBody>
                  {enrolledSections.map((s) => (
                    <TRow key={s.id}>
                      <TCell>{s.name}</TCell>
                      <TCell>{formatTeacher(s)}</TCell>
                      <TCell>{formatSchedule(s)}</TCell>
                      <TCell>{formatRoom(s)}</TCell>
                      <TCell>Enrolled</TCell>
                      <TCell>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={unenrollingId === s.id}
                          onClick={() => handleUnenroll(s.id)}
                        >
                          {unenrollingId === s.id ? "Unenrolling…" : "Unenroll"}
                        </Button>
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
            <CardTitle>Weekly timetable</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {enrolledSections.length === 0 ? (
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Once you enroll in sections, your weekly timetable will appear
                here.
              </p>
            ) : (
              <Table>
                <THead>
                  <TRow>
                    <THeadCell></THeadCell>
                    {timetableDays.map((day) => (
                      <THeadCell key={day}>{day}</THeadCell>
                    ))}
                  </TRow>
                </THead>
                <TBody>
                  {timetableTimes.map((time) => (
                    <TRow key={time}>
                      <TCell className="whitespace-nowrap text-xs font-medium text-gray-600 dark:text-gray-300">
                        {time}
                      </TCell>
                      {timetableDays.map((day) => {
                        const key = `${day}-${time}`;
                        const cell = timetable.get(key);

                        return (
                          <TCell key={day} className="align-top text-xs">
                            {cell ? (
                              <div className="space-y-0.5">
                                <div className="font-medium">
                                  {cell.courseCode
                                    ? `${cell.courseCode} · `
                                    : null}
                                  {cell.courseName}
                                </div>
                                {cell.creditsLabel && (
                                  <div className="text-gray-600 dark:text-gray-300">
                                    {cell.creditsLabel}
                                  </div>
                                )}
                                <div className="text-gray-600 dark:text-gray-300">
                                  {cell.teacherName}
                                </div>
                                <div className="text-gray-600 dark:text-gray-300">
                                  {cell.roomName}
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400 dark:text-gray-500">
                                
                              </span>
                            )}
                          </TCell>
                        );
                      })}
                    </TRow>
                  ))}
                </TBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Other available sections</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loadingSections && (
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Loading available sections…
              </p>
            )}
            {friendlySectionsError && (
              <p className="text-sm text-red-600 dark:text-red-400">
                {friendlySectionsError}
              </p>
            )}
            {!loadingSections && !sectionsError && sections.length === 0 && (
              <p className="text-sm text-gray-600 dark:text-gray-300">
                No available sections for the active semester.
              </p>
            )}
            {!loadingSections &&
              !sectionsError &&
              sections.length > 0 &&
              otherSections.length === 0 && (
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  You are already enrolled in all available sections for the
                  courses you can take this semester.
                </p>
              )}
            {otherSections.length > 0 && (
              <Table>
                <THead>
                  <TRow>
                    <THeadCell>Course</THeadCell>
                    <THeadCell>Teacher</THeadCell>
                    <THeadCell>Schedule</THeadCell>
                    <THeadCell>Room</THeadCell>
                    <THeadCell>Remaining capacity</THeadCell>
                    <THeadCell></THeadCell>
                  </TRow>
                </THead>
                <TBody>
                  {otherSections.map((s) => {
                    const status = s.enrollmentStatus;
                    const isEnrolledHere = status === "ENROLLED";
                    const isCourseEnrolledElsewhere =
                      status === "COURSE_ENROLLED";

                    let label: string;
                    if (enrollingId === s.id) {
                      label = "Enrolling…";
                    } else if (isEnrolledHere) {
                      label = "Enrolled";
                    } else if (isCourseEnrolledElsewhere) {
                      label = "Enrolled (other section)";
                    } else if (s.capacityLeft <= 0) {
                      label = "Full";
                    } else {
                      label = "Enroll";
                    }

                    const disabled =
                      enrollingId === s.id ||
                      isEnrolledHere ||
                      isCourseEnrolledElsewhere ||
                      s.capacityLeft <= 0;

                    return (
                      <TRow key={s.id}>
                        <TCell>{s.name}</TCell>
                        <TCell>{formatTeacher(s)}</TCell>
                        <TCell>{formatSchedule(s)}</TCell>
                        <TCell>{formatRoom(s)}</TCell>
                        <TCell>{s.capacityLeft}</TCell>
                        <TCell>
                          <Button
                            size="sm"
                            disabled={disabled}
                            onClick={() => !disabled && handleEnroll(s.id)}
                          >
                            {label}
                          </Button>
                        </TCell>
                      </TRow>
                    );
                  })}
                </TBody>
              </Table>
            )}

            {enrollMessage && (
              <p className="text-sm text-emerald-700 dark:text-emerald-400">
                {enrollMessage}
              </p>
            )}
            {enrollError && (
              <p className="text-sm text-red-600 dark:text-red-400">
                {enrollError}
              </p>
            )}
          </CardContent>
        </Card>

        {!user?.studentId && (
          <p className="text-sm text-red-600 dark:text-red-400">
            Warning: your user account is not linked to a student record, so
            enrollment may not work as expected.
          </p>
        )}
      </div>
    </RequireRole>
  );
}
