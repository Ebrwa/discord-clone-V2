import { Outlet, useParams } from "react-router-dom";
import type { Id } from "../../convex/_generated/dataModel";
import { ChannelSidebar } from "../components/layout/ChannelSidebar";
import { MemberList } from "../components/layout/MemberList";

/**
 * Server shell: channel sidebar (left), routed channel pane (center),
 * member list with presence (right) — tasks.md T022.
 */
export default function ServerPage() {
  const { serverId } = useParams<{ serverId: Id<"servers"> }>();
  if (serverId === undefined) {
    return null;
  }

  return (
    <div className="flex h-full">
      <ChannelSidebar serverId={serverId} />
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
      <MemberList serverId={serverId} />
    </div>
  );
}
