import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

/**
 * Owner-only invite management: view/copy the current invite link
 * (FR-006, servers.getInviteCode) and regenerate it, killing the old
 * link (FR-007, servers.regenerateInvite).
 */
export function InviteModal({
  serverId,
  onClose,
}: {
  serverId: Id<"servers">;
  onClose: () => void;
}) {
  const invite = useQuery(api.servers.getInviteCode, { serverId });
  const regenerate = useMutation(api.servers.regenerateInvite);
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const inviteUrl =
    invite === undefined
      ? null
      : `${window.location.origin}/invite/${invite.inviteCode}`;

  async function handleCopy() {
    if (inviteUrl === null) {
      return;
    }
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleRegenerate() {
    if (
      !window.confirm(
        "Regenerate the invite link? The current link will stop working immediately.",
      )
    ) {
      return;
    }
    setRegenerating(true);
    try {
      await regenerate({ serverId });
    } finally {
      setRegenerating(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-lg bg-sidebar p-6 shadow-xl"
      >
        <h2 className="mb-4 text-lg font-semibold text-white">
          Invite people
        </h2>
        <p className="mb-2 text-sm text-text-muted">
          Anyone with this link can join the server:
        </p>
        <div className="mb-4 flex gap-2">
          <input
            readOnly
            value={inviteUrl ?? "Loading…"}
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 rounded bg-rail p-2 text-sm text-text-normal outline-none"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={inviteUrl === null}
            className="rounded bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {copied ? "Copied!" : "Copy"}
          </button>
        </div>
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => void handleRegenerate()}
            disabled={regenerating}
            className="text-sm text-danger hover:underline disabled:opacity-50"
          >
            {regenerating ? "Regenerating…" : "Regenerate link"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-4 py-2 text-text-muted hover:text-text-normal"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
