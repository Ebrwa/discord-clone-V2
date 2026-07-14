import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { InviteModal } from "../servers/InviteModal";
import { VoiceChannelConnectedUsers } from "./VoiceChannelConnectedUsers";

/**
 * Channel list for the current server (FR-012), plus owner-facing invite
 * management and the member-facing leave action (FR-011).
 */
export function ChannelSidebar({ serverId }: { serverId: Id<"servers"> }) {
  const servers = useQuery(api.servers.listForCurrentUser);
  const channels = useQuery(api.channels.listForServer, { serverId });
  const members = useQuery(api.serverMembers.list, { serverId });
  const currentUser = useQuery(api.users.getCurrentUser);
  const leave = useMutation(api.serverMembers.leave);
  const navigate = useNavigate();
  const [inviteOpen, setInviteOpen] = useState(false);

  const server = servers?.find((s) => s._id === serverId);
  const isOwner =
    members?.some((m) => m.userId === currentUser?._id && m.isOwner) ?? false;

  async function handleLeave() {
    if (!window.confirm(`Leave ${server?.name ?? "this server"}?`)) {
      return;
    }
    await leave({ serverId });
    navigate("/");
  }

  const textChannels = (channels ?? []).filter((c) => c.type === "text");
  const voiceChannels = (channels ?? []).filter((c) => c.type === "voice");

  return (
    <div className="flex h-full w-60 shrink-0 flex-col bg-sidebar">
      <header className="border-b border-rail px-4 py-3 font-semibold text-white">
        {server?.name ?? "…"}
      </header>
      <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto p-2">
        <div>
          <h3 className="px-2 pb-1 text-xs font-semibold uppercase text-text-muted">
            Text channels
          </h3>
          {textChannels.map((channel) => (
            <NavLink
              key={channel._id}
              to={`channels/${channel._id}`}
              className={({ isActive }) =>
                `block rounded px-2 py-1 text-sm ${
                  isActive
                    ? "bg-chat-hover text-white"
                    : "text-text-muted hover:bg-chat-hover hover:text-text-normal"
                }`
              }
            >
              # {channel.name}
            </NavLink>
          ))}
        </div>
        {voiceChannels.length > 0 && (
          <div>
            <h3 className="px-2 pb-1 text-xs font-semibold uppercase text-text-muted">
              Voice channels
            </h3>
            {voiceChannels.map((channel) => (
              <div key={channel._id}>
                <NavLink
                  to={`voice/${channel._id}`}
                  className={({ isActive }) =>
                    `block rounded px-2 py-1 text-sm ${
                      isActive
                        ? "bg-chat-hover text-white"
                        : "text-text-muted hover:bg-chat-hover hover:text-text-normal"
                    }`
                  }
                >
                  🔊 {channel.name}
                </NavLink>
                <VoiceChannelConnectedUsers channelId={channel._id} />
              </div>
            ))}
          </div>
        )}
      </nav>
      <footer className="space-y-1 border-t border-rail p-2">
        {isOwner && (
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="w-full rounded px-2 py-1 text-left text-sm text-text-muted hover:bg-chat-hover hover:text-text-normal"
          >
            Invite people
          </button>
        )}
        {!isOwner && (
          <button
            type="button"
            onClick={() => void handleLeave()}
            className="w-full rounded px-2 py-1 text-left text-sm text-danger hover:bg-chat-hover"
          >
            Leave server
          </button>
        )}
      </footer>
      {inviteOpen && (
        <InviteModal serverId={serverId} onClose={() => setInviteOpen(false)} />
      )}
    </div>
  );
}
