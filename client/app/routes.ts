import { type RouteConfig, index } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  { path: "/login", file: "routes/login.tsx" },
  {
    path: "/",
    file: "routes/_auth.tsx",
    children: [
      { path: "admin/schedules", file: "routes/_auth.admin.schedules.tsx" },
      { path: "admin/utilization", file: "routes/_auth.admin.utilization.tsx" },
      { path: "student/courses", file: "routes/_auth.student.courses.tsx" },
    ],
  },
] satisfies RouteConfig;
