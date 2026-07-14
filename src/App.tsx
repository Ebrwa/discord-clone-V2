import { Outlet } from "react-router-dom";
import { usePresenceHeartbeat } from "./hooks/usePresenceHeartbeat";
import { UserBar } from "./components/layout/UserBar";

/**
 * Authenticated app shell: left server rail (populated in User Story 1),
 * the routed main pane, and the current-user bar. Rendered only inside
 * RequireAuth (see router.tsx).
 */
export default function App() {
  usePresenceHeartbeat(true);

  return (
    <div className="flex h-full">
      <nav className="flex w-[72px] flex-col items-center gap-2 bg-rail py-3">
        {/* Server rail — populated by User Story 1 (T022) */}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="min-h-0 flex-1">
          <Outlet />
        </main>
        <UserBar />
      </div>
    </div>
  );
}
