import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

/** Owner-only channel creation (FR-013): name + text/voice type. */
export function CreateChannelModal({
  serverId,
  onClose,
}: {
  serverId: Id<"servers">;
  onClose: () => void;
}) {
  const create = useMutation(api.channels.create);
  const [name, setName] = useState("");
  const [type, setType] = useState<"text" | "voice">("text");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setCreating(true);
    try {
      await create({ serverId, name, type });
      onClose();
    } catch {
      setError("Could not create the channel.");
      setCreating(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <form
        onSubmit={handleCreate}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-lg bg-sidebar p-6 shadow-xl"
      >
        <h2 className="mb-4 text-lg font-semibold text-white">
          Create a channel
        </h2>
        {error && (
          <p className="mb-3 rounded bg-danger/20 p-2 text-sm text-red-300">
            {error}
          </p>
        )}
        <div className="mb-4 flex gap-2">
          <button
            type="button"
            onClick={() => setType("text")}
            className={`flex-1 rounded p-2 text-sm ${
              type === "text"
                ? "bg-accent text-white"
                : "bg-rail text-text-muted"
            }`}
          >
            # Text
          </button>
          <button
            type="button"
            onClick={() => setType("voice")}
            className={`flex-1 rounded p-2 text-sm ${
              type === "voice"
                ? "bg-accent text-white"
                : "bg-rail text-text-muted"
            }`}
          >
            🔊 Voice
          </button>
        </div>
        <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
          Channel name
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={100}
          autoFocus
          className="mb-6 w-full rounded bg-rail p-2 text-text-normal outline-none focus:ring-2 focus:ring-accent"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded px-4 py-2 text-text-muted hover:text-text-normal"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={creating}
            className="rounded bg-accent px-4 py-2 font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {creating ? "Creating…" : "Create"}
          </button>
        </div>
      </form>
    </div>
  );
}
