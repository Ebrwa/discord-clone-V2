import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

/**
 * Owner-only server administration (T045): rename the server (FR-009),
 * remove members (FR-010), delete the server (FR-031). Rendered only for
 * the owner — non-owners never see the entry point (ChannelSidebar gates
 * it), and every mutation is owner-checked server-side regardless.
 */
export function ServerSettingsModal({
  serverId,
  onClose,
}: {
  serverId: Id<"servers">;
  onClose: () => void;
}) {
  const servers = useQuery(api.servers.listForCurrentUser);
  const members = useQuery(api.serverMembers.list, { serverId });
  const rename = useMutation(api.servers.rename);
  const removeMember = useMutation(api.serverMembers.remove);
  const deleteServer = useMutation(api.servers.deleteServer);
  const navigate = useNavigate();

  const server = servers?.find((s) => s._id === serverId);
  const [name, setName] = useState(server?.name ?? "");
  const [error, setError] = useState<string | null>(null);

  async function handleRename(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await rename({ serverId, name });
    } catch {
      setError("Could not rename the server.");
    }
  }

  async function handleRemove(userId: Id<"users">, memberName: string) {
    if (!window.confirm(`Remove ${memberName} from the server?`)) {
      return;
    }
    await removeMember({ serverId, userId });
  }

  async function handleDeleteServer() {
    if (
      !window.confirm(
        `Delete ${server?.name ?? "this server"}? This permanently removes all its channels and messages for everyone.`,
      )
    ) {
      return;
    }
    await deleteServer({ serverId });
    onClose();
    navigate("/");
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[80vh] w-full max-w-md flex-col rounded-lg bg-sidebar p-6 shadow-xl"
      >
        <h2 className="mb-4 text-lg font-semibold text-white">
          Server settings
        </h2>
        {error && (
          <p className="mb-3 rounded bg-danger/20 p-2 text-sm text-red-300">
            {error}
          </p>
        )}

        <form onSubmit={handleRename} className="mb-6">
          <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
            Server name
          </label>
          <div className="flex gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              className="min-w-0 flex-1 rounded bg-rail p-2 text-text-normal outline-none focus:ring-2 focus:ring-accent"
            />
            <button
              type="submit"
              className="rounded bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
            >
              Save
            </button>
          </div>
        </form>

        <div className="mb-6 min-h-0 flex-1 overflow-y-auto">
          <h3 className="mb-2 text-xs font-semibold uppercase text-text-muted">
            Members
          </h3>
          <ul className="space-y-1">
            {(members ?? []).map((member) => (
              <li
                key={member.userId}
                className="flex items-center justify-between rounded px-2 py-1 hover:bg-chat-hover"
              >
                <span className="min-w-0 truncate text-sm">
                  {member.name ?? "Unknown user"}
                  {member.isOwner && " 👑"}
                </span>
                {!member.isOwner && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleRemove(
                        member.userId,
                        member.name ?? "this member",
                      )
                    }
                    className="text-xs text-danger hover:underline"
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-between border-t border-rail pt-4">
          <button
            type="button"
            onClick={() => void handleDeleteServer()}
            className="rounded bg-danger px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Delete server
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-4 py-2 text-sm text-text-muted hover:text-text-normal"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
