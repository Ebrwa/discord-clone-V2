import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

/**
 * Ongoing profile editing (the second half of FR-002; signup captures the
 * initial display name). Avatar is a URL — v1 has no file uploads (spec
 * Out of Scope), so a pasted image URL is the whole mechanism.
 */
export function ProfileSettingsModal({ onClose }: { onClose: () => void }) {
  const user = useQuery(api.users.getCurrentUser);
  const updateProfile = useMutation(api.users.updateProfile);
  const [name, setName] = useState("");
  const [image, setImage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name ?? "");
      setImage(user.image ?? "");
    }
  }, [user]);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      setError("Display name cannot be empty.");
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        name: trimmedName,
        ...(image.trim().length > 0 ? { image: image.trim() } : {}),
      });
      onClose();
    } catch {
      setError("Could not save the profile. Check the values and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-lg bg-sidebar p-6 shadow-xl"
      >
        <h2 className="mb-4 text-lg font-semibold text-white">
          Profile settings
        </h2>
        {error && (
          <p className="mb-3 rounded bg-danger/20 p-2 text-sm text-red-300">
            {error}
          </p>
        )}
        <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
          Display name
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={50}
          required
          className="mb-4 w-full rounded bg-rail p-2 text-text-normal outline-none focus:ring-2 focus:ring-accent"
        />
        <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
          Avatar URL
        </label>
        <input
          value={image}
          onChange={(e) => setImage(e.target.value)}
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
            disabled={saving}
            className="rounded bg-accent px-4 py-2 font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
