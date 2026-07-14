import { Outlet, useParams } from "react-router-dom";

/**
 * Server shell: channel sidebar + member list around the routed channel
 * pane. Placeholder until User Story 1 (T022) wires channels.listForServer
 * and serverMembers.list.
 */
export default function ServerPage() {
  const { serverId } = useParams();

  return (
    <div className="flex h-full">
      <aside className="w-60 shrink-0 bg-sidebar p-3 text-text-muted">
        Channels for server {serverId} appear here in User Story 1.
      </aside>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
