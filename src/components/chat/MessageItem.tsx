import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

export type MessageData = {
  _id: Id<"messages">;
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
 * (FR-017), and edit/delete controls for the author's own messages
 * (FR-017/FR-018).
 */
export function MessageItem({
  message,
  author,
  isOwn,
}: {
  message: MessageData;
  author: AuthorProfile | undefined;
  isOwn: boolean;
}) {
  const editMessage = useMutation(api.messages.edit);
  const deleteMessage = useMutation(api.messages.deleteMessage);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState("");

  async function handleSaveEdit() {
    const content = draft.trim();
    if (content.length === 0 || content === message.content) {
      setIsEditing(false);
      return;
    }
    await editMessage({ messageId: message._id, content });
    setIsEditing(false);
  }

  async function handleDelete() {
    if (window.confirm("Delete this message?")) {
      await deleteMessage({ messageId: message._id });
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
