import type { Route } from "./+types/home";
import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "~/auth/auth-context";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Maplewood Scheduler" },
    {
      name: "description",
      content: "Scheduling portal for Maplewood High School",
    },
  ];
}

export default function Home() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;

    if (!user) {
      navigate("/login", { replace: true });
      return;
    }

    if (user.role === "ADMIN") {
      navigate("/admin/schedules", { replace: true });
    } else if (user.role === "STUDENT") {
      navigate("/student/courses", { replace: true });
    } else {
      navigate("/login", { replace: true });
    }
  }, [user, loading, navigate]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 text-sm text-gray-600 dark:bg-gray-950 dark:text-gray-300">
      <p>Redirecting…</p>
    </main>
  );
}
