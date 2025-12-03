import { NavLink, Outlet } from "react-router";
import { RequireAuth, useAuth } from "~/auth/auth-context";
import { Button } from "~/components/ui/button";

export default function AuthLayout() {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const isStudent = user?.role === "STUDENT";

  return (
    <RequireAuth>
      <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-50">
        <header className="flex items-center justify-between border-b border-gray-200 bg-white px-6 py-3 dark:border-gray-800 dark:bg-gray-900">
          <div className="text-base font-semibold tracking-tight">
            Maplewood Scheduler
          </div>
          <div className="flex items-center gap-4 text-sm">
            {user && (
              <div className="flex flex-col text-right leading-tight">
                <span className="font-medium">{user.email}</span>
                <span className="text-xs capitalize text-gray-500 dark:text-gray-400">
                  {user.role.toLowerCase()}
                </span>
              </div>
            )}
            <Button variant="outline" size="sm" onClick={logout}>
              Logout
            </Button>
          </div>
        </header>
        <div className="flex min-h-[calc(100vh-3.25rem)]">
          <aside className="w-56 border-r border-gray-200 bg-white px-4 py-4 text-sm dark:border-gray-800 dark:bg-gray-900">
            <nav className="space-y-2">
              {isAdmin && (
                <>
                  <p className="px-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Admin
                  </p>
                  <NavItem to="/admin/schedules" label="Generate schedule" />
                  <NavItem to="/admin/utilization" label="Utilization" />
                </>
              )}
              {isStudent && (
                <>
                  <p className="mt-4 px-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Student
                  </p>
                  <NavItem to="/student/courses" label="Available courses" />
                </>
              )}
            </nav>
          </aside>
          <main className="flex-1 p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </RequireAuth>
  );
}

function NavItem({ to, label }: { to: string; label: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        [
          "flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors",
          isActive
            ? "bg-blue-600 text-white dark:bg-blue-500"
            : "text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800",
        ].join(" ")
      }
    >
      {label}
    </NavLink>
  );
}
