export interface AcademicProgressDto {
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
}
