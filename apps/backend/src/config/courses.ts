export const courses = {
  "management-information-systems": {
    label: "Management Information Systems",
    bucket: "management-information-systems"
  },
  "principles-of-marketing": {
    label: "Principles of Marketing",
    bucket: "principles-of-marketing"
  },
  "production-management": {
    label: "Production Management",
    bucket: "production-management"
  },
  "theory-of-advertising": {
    label: "Theory of Advertising",
    bucket: "theory-of-advertising"
  }
} as const;

export type CourseId = keyof typeof courses;

export function isCourseId(value: string): value is CourseId {
  return value in courses;
}

export const courseOptions = Object.entries(courses).map(([id, course]) => ({
  id,
  label: course.label
}));
