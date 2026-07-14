import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { InviteModal } from "../servers/InviteModal";
import { CreateChannelModal } from "../servers/CreateChannelModal";
import { ServerSettingsModal } from "../servers/ServerSettingsModal";
import { VoiceChannelConnectedUsers } from "./VoiceChannelConnectedUsers";

type ChannelRow = { _id: Id<"channels">; name: string; type: "text" | "voice" };

/**
 * Channel list for the current server (FR-012), plus owner-facing server
 * settings / invite / channel management (FR-013) and the member-facing
 * leave action (FR-011). Owner-only controls are hidden for non-owners;
 * every underlying mutation is owner-checked server-side regardless.
 */
export function ChannelSidebar({ serverId }: { serverId: Id<"servers"> }) {
  const servers = useQuery(api.servers.listForCurrentUser);
  const channels = useQuery(api.channels.listForServer, { serverId });
  const members = useQuery(api.serverMembers.list, { serverId });
  const currentUser = useQuery(api.users.getCurrentUser);
  const leave = useMutation(api.serverMembers.leave);
  const renameChannel = useMutation(api.channels.rename);
  const deleteChannel = useMutation(api.channels.deleteChannel);
  const navigate = useNavigate();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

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

  async function handleRenameChannel(channel: ChannelRow) {
    const next = window.prompt("Rename channel", channel.name);
    if (next !== null && next.trim().length > 0) {
      await renameChannel({ channelId: channel._id, name: next.trim() });
    }
  }

  async function handleDeleteChannel(channel: ChannelRow) {
    if (
      window.confirm(
        `Delete "${channel.name}"? Its messages will be permanently removed.`,
      )
    ) {
      await deleteChannel({ channelId: channel._id });
    }
  }

  const textChannels = (channels ?? []).filter((c) => c.type === "text");
  const voiceChannels = (channels ?? []).filter((c) => c.type === "voice");

  function renderChannelRow(channel: ChannelRow, to: string, label: string) {
    return (
      <div key={channel._id} className="group flex items-center">
        <NavLink
          to={to}
          className={({ isActive }) =>
            `flex-1 rounded px-2 py-1 text-sm ${
              isActive
                ? "bg-chat-hover text-white"
                : "text-text-muted hover:bg-chat-hover hover:text-text-normal"
            }`
          }
        >
          {label}
        </NavLink>
        {isOwner && (
          <span className="hidden gap-1 pr-1 text-xs group-hover:flex">
            <button
              type="button"
              title="Rename channel"
              onClick={() => void handleRenameChannel(channel)}
              className="text-text-muted hover:text-text-normal"
            >
              ✎
            </button>
            <button
              type="button"
              title="Delete channel"
              onClick={() => void handleDeleteChannel(channel)}
              className="text-text-muted hover:text-danger"
            >
              ✕
            </button>
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full w-60 shrink-0 flex-col bg-sidebar">
      <header className="flex items-center justify-between border-b border-rail px-4 py-3">
        <span className="min-w-0 truncate font-semibold text-white">
          {server?.name ?? "…"}
        </span>
        {isOwner && (
          <button
            type="button"
            title="Server settings"
            onClick={() => setSettingsOpen(true)}
            className="shrink-0 text-text-muted hover:text-text-normal"
          >
            ⚙️
          </button>
        )}
      </header>
      <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto p-2">
        <div>
          <div className="flex items-center justify-between px-2 pb-1">
            <h3 className="text-xs font-semibold uppercase text-text-muted">
              Text channels
            </h3>
            {isOwner && (
              <button
                type="button"
                title="Create channel"
                onClick={() => setCreateChannelOpen(true)}
                className="text-text-muted hover:text-text-normal"
              >
                +
              </button>
            )}
          </div>
          {textChannels.map((channel) =>
            renderChannelRow(channel, `channels/${channel._id}`, `# ${channel.name}`),
          )}
        </div>
        {(voiceChannels.length > 0 || isOwner) && (
          <div>
            <h3 className="px-2 pb-1 text-xs font-semibold uppercase text-text-muted">
              Voice channels
            </h3>
            {voiceChannels.map((channel) => (
              <div key={channel._id}>
                {renderChannelRow(
                  channel,
                  `voice/${channel._id}`,
                  `🔊 ${channel.name}`,
                )}
                <VoiceChannelConnectedUsers channelId={channel._id} />
              </div>
            ))}
          </div>
        )}
      </nav>
      <footer className="space-y-1 border-t border-rail p-2">
        {isOwner ? (
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="w-full rounded px-2 py-1 text-left text-sm text-text-muted hover:bg-chat-hover hover:text-text-normal"
          >
            Invite people
          </button>
        ) : (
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
      {createChannelOpen && (
        <CreateChannelModal
          serverId={serverId}
          onClose={() => setCreateChannelOpen(false)}
        />
      )}
      {settingsOpen && (
        <ServerSettingsModal
          serverId={serverId}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
