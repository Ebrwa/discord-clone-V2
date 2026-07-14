import { Outlet } from "react-router-dom";
import { usePresenceHeartbeat } from "./hooks/usePresenceHeartbeat";
import { UserBar } from "./components/layout/UserBar";
import { ServerRail } from "./components/layout/ServerRail";

/**
 * Authenticated app shell: left server rail, the routed main pane, and
 * the current-user bar. Rendered only inside RequireAuth (see router.tsx).
 */
export default function App() {
  usePresenceHeartbeat(true);

  return (
    <div className="flex h-full">
      <nav className="flex w-[72px] shrink-0 flex-col items-center gap-2 overflow-y-auto bg-rail py-3">
        <ServerRail />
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
