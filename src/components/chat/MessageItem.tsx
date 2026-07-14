import { useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";

export type MessageData = {
  // A channel message or a direct message — the rendering is identical
  // (contracts/direct-messages.md), so this component is agnostic to which.
  _id: Id<"messages"> | Id<"directMessages">;
  authorId: Id<"users">;
  content: string;
  createdAt: number;
  editedAt?: number;
};

export type AuthorProfile = {
  name?: string;
  image?: string;
};

function formatTimestamp(ms: number): string {
  const date = new Date(ms);
  const today = new Date();
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
  const time = date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  return sameDay ? `Today at ${time}` : `${date.toLocaleDateString()} ${time}`;
}

/**
 * One message row: author avatar/name (resolved by the parent via
 * users.getProfiles — FR-016), timestamp, content, "(edited)" marker
 * (FR-017), and edit/delete controls for the author's own messages.
 * Edit/delete are injected by the parent so the same component serves
 * both channel messages and direct messages.
 */
export function MessageItem({
  message,
  author,
  isOwn,
  onEdit,
  onDelete,
}: {
  message: MessageData;
  author: AuthorProfile | undefined;
  isOwn: boolean;
  onEdit: (content: string) => void | Promise<unknown>;
  onDelete: () => void | Promise<unknown>;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState("");

  async function handleSaveEdit() {
    const content = draft.trim();
    if (content.length === 0 || content === message.content) {
      setIsEditing(false);
      return;
    }
    await onEdit(content);
    setIsEditing(false);
  }

  async function handleDelete() {
    if (window.confirm("Delete this message?")) {
      await onDelete();
    }
  }

  return (
    <div className="group flex gap-3 px-4 py-1 hover:bg-chat-hover">
      {author?.image ? (
        <img
          src={author.image}
          alt=""
          className="mt-0.5 h-9 w-9 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white">
          {(author?.name ?? "?").charAt(0).toUpperCase()}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-semibold text-white">
            {author?.name ?? "Unknown user"}
          </span>
          <span className="text-xs text-text-muted">
            {formatTimestamp(message.createdAt)}
          </span>
          {isOwn && !isEditing && (
            <span className="hidden gap-2 text-xs group-hover:flex">
              <button
                type="button"
                onClick={() => {
                  setDraft(message.content);
                  setIsEditing(true);
                }}
                className="text-text-muted hover:text-text-normal"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="text-text-muted hover:text-danger"
              >
                Delete
              </button>
            </span>
          )}
        </div>
        {isEditing ? (
          <div className="mt-1">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  void handleSaveEdit();
                }
                if (e.key === "Escape") {
                  setIsEditing(false);
                }
              }}
              autoFocus
              className="w-full rounded bg-rail p-2 text-sm text-text-normal outline-none focus:ring-2 focus:ring-accent"
            />
            <p className="mt-1 text-xs text-text-muted">
              Enter to save · Escape to cancel
            </p>
          </div>
        ) : (
          <p className="whitespace-pre-wrap break-words text-sm">
            {message.content}
            {message.editedAt !== undefined && (
              <span className="ml-1 text-xs text-text-muted">(edited)</span>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
