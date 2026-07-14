import { useMemo } from "react";
import { NavLink } from "react-router-dom";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

/**
 * Persistent list of the user's DM conversations (T041), shown in the
 * home sidebar. Presence dots come from presence.getStatuses (FR-003
 * covers DM presence). New conversations are started by clicking a member
 * in a server's MemberList.
 */
export function DirectMessageList() {
  const threads = useQuery(api.directMessageThreads.listForCurrentUser) ?? [];
  const otherIds = useMemo(
    () => threads.map((t) => t.otherUser._id),
    [threads],
  );
  const statuses = useQuery(
    api.presence.getStatuses,
    otherIds.length > 0 ? { userIds: otherIds } : "skip",
  );
  const onlineById = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const status of statuses ?? []) {
      map.set(status.userId, status.online);
    }
    return map;
  }, [statuses]);

  return (
    <div className="flex h-full w-60 shrink-0 flex-col bg-sidebar">
      <header className="border-b border-rail px-4 py-3 font-semibold text-white">
        Direct Messages
      </header>
      <nav className="min-h-0 flex-1 overflow-y-auto p-2">
        {threads.length === 0 && (
          <p className="px-2 py-1 text-sm text-text-muted">
            No conversations yet. Click a member in a server to start one.
          </p>
        )}
        {threads.map((thread) => {
          const online = onlineById.get(thread.otherUser._id) ?? false;
          return (
            <NavLink
              key={thread._id}
              to={`/dm/${thread._id}`}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded px-2 py-1 text-sm ${
                  isActive
                    ? "bg-chat-hover text-white"
                    : "text-text-muted hover:bg-chat-hover hover:text-text-normal"
                }`
              }
            >
              <span className="relative">
                {thread.otherUser.image ? (
                  <img
                    src={thread.otherUser.image}
                    alt=""
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white">
                    {(thread.otherUser.name ?? "?").charAt(0).toUpperCase()}
                  </span>
                )}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-sidebar ${
                    online ? "bg-green-500" : "bg-gray-500"
                  }`}
                />
              </span>
              <span className="min-w-0 truncate">
                {thread.otherUser.name ?? "Unknown user"}
              </span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
