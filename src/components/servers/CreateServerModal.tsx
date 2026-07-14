import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";

/** Create a server (FR-004): name + optional image URL, then jump into it. */
export function CreateServerModal({ onClose }: { onClose: () => void }) {
  const create = useMutation(api.servers.create);
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const serverId = await create({
        name,
        ...(imageUrl.trim().length > 0 ? { imageUrl: imageUrl.trim() } : {}),
      });
      onClose();
      navigate(`/servers/${serverId}`);
    } catch {
      setError("Could not create the server. Check the name and try again.");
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
          Create a server
        </h2>
        {error && (
          <p className="mb-3 rounded bg-danger/20 p-2 text-sm text-red-300">
            {error}
          </p>
        )}
        <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
          Server name
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={100}
          autoFocus
          className="mb-4 w-full rounded bg-rail p-2 text-text-normal outline-none focus:ring-2 focus:ring-accent"
        />
        <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
          Image URL (optional)
        </label>
        <input
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
          type="url"
          placeholder="https://…"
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
