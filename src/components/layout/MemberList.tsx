import { useMutation, useQuery } from "convex/react";
import { useNavigate } from "react-router-dom";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

/**
 * Member sidebar with live online/offline status (FR-008). Clicking
 * another member opens (or reopens) a 1:1 DM with them (FR-021) — this is
 * the entry point for starting a direct message.
 */
export function MemberList({ serverId }: { serverId: Id<"servers"> }) {
  const members = useQuery(api.serverMembers.list, { serverId });
  const currentUser = useQuery(api.users.getCurrentUser);
  const openOrGet = useMutation(api.directMessageThreads.openOrGet);
  const navigate = useNavigate();

  async function openDm(otherUserId: Id<"users">) {
    const threadId = await openOrGet({ otherUserId });
    navigate(`/dm/${threadId}`);
  }

  return (
    <aside className="w-56 shrink-0 overflow-y-auto bg-sidebar p-3">
      <h3 className="pb-2 text-xs font-semibold uppercase text-text-muted">
        Members — {members?.length ?? 0}
      </h3>
      <ul className="space-y-1">
        {(members ?? []).map((member) => {
          const isSelf = member.userId === currentUser?._id;
          const row = (
            <>
              <span className="relative">
                {member.image ? (
                  <img
                    src={member.image}
                    alt=""
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white">
                    {(member.name ?? "?").charAt(0).toUpperCase()}
                  </span>
                )}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-sidebar ${
                    member.online ? "bg-green-500" : "bg-gray-500"
                  }`}
                />
              </span>
              <span className="min-w-0 truncate text-sm">
                {member.name ?? "Unknown user"}
              </span>
              {member.isOwner && (
                <span title="Server owner" className="text-xs">
                  👑
                </span>
              )}
            </>
          );
          return (
            <li key={member.userId} className={member.online ? "" : "opacity-40"}>
              {isSelf ? (
                <div className="flex items-center gap-2 rounded px-2 py-1">
                  {row}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void openDm(member.userId)}
                  title={`Message ${member.name ?? "user"}`}
                  className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-chat-hover"
                >
                  {row}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
