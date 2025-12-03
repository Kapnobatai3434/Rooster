export const ENROLLMENT_STATUSES = {
  ENROLLED: 'ENROLLED',
  PENDING: 'PENDING',
} as const;

export type EnrollmentStatus =
  (typeof ENROLLMENT_STATUSES)[keyof typeof ENROLLMENT_STATUSES];
