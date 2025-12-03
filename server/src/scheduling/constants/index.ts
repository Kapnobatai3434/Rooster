export const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
export const TIME_SLOTS = [
  '09:00',
  '10:00',
  '11:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
];
export const TIME_INDEX = new Map(TIME_SLOTS.map((t, i) => [t, i] as const));
export const TEACHER_MAX_HOURS_PER_DAY = 4;
export const SECTION_CAPACITY_DEFAULT = 10;
