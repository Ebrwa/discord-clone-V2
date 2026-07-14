import { useMemo } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import {
  MessageItem,
  type AuthorProfile,
  type MessageData,
} from "./MessageItem";

// How close to the visual top (= scroll end in a column-reverse container)
// the user must be before the next page of history loads.
const LOAD_MORE_THRESHOLD_PX = 100;

/**
 * Newest-first message feed with infinite scroll (FR-019). Shared by
 * channels and DMs — the parent supplies the paginated message array and
 * the edit/delete handlers bound to the right Convex functions.
 *
 * The container is flex-col-reverse, so the newest-first query order
 * renders newest at the bottom and the browser keeps the view pinned
 * there as new messages arrive. In a reversed container scrollTop is 0 at
 * the bottom and grows negative scrolling up.
 *
 * Author names/avatars are resolved here via one batched
 * users.getProfiles call over the visible messages' authorIds (FR-016) —
 * the message queries intentionally return only authorId.
 */
export function MessageList({
  messages,
  currentUserId,
  canLoadMore,
  isLoadingMore,
  onLoadMore,
  onEditMessage,
  onDeleteMessage,
}: {
  messages: MessageData[];
  currentUserId: Id<"users"> | undefined;
  canLoadMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  onEditMessage: (
    messageId: MessageData["_id"],
    content: string,
  ) => void | Promise<unknown>;
  onDeleteMessage: (messageId: MessageData["_id"]) => void | Promise<unknown>;
}) {
  const authorIds = useMemo(
    () => [...new Set(messages.map((m) => m.authorId))].sort(),
    [messages],
  );
  const profiles = useQuery(
    api.users.getProfiles,
    authorIds.length > 0 ? { userIds: authorIds } : "skip",
  );
  const profileById = useMemo(() => {
    const map = new Map<Id<"users">, AuthorProfile>();
    for (const profile of profiles ?? []) {
      map.set(profile._id, { name: profile.name, image: profile.image });
    }
    return map;
  }, [profiles]);

  function handleScroll(event: React.UIEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    const distanceFromTop = el.scrollHeight - el.clientHeight + el.scrollTop;
    if (distanceFromTop < LOAD_MORE_THRESHOLD_PX && canLoadMore) {
      onLoadMore();
    }
  }

  return (
    <div
      onScroll={handleScroll}
      className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto py-2"
    >
      {messages.map((message) => (
        <MessageItem
          key={message._id}
          message={message}
          author={profileById.get(message.authorId)}
          isOwn={message.authorId === currentUserId}
          onEdit={(content) => onEditMessage(message._id, content)}
          onDelete={() => onDeleteMessage(message._id)}
        />
      ))}
      {isLoadingMore && (
        <p className="px-4 py-2 text-center text-xs text-text-muted">
          Loading older messages…
        </p>
      )}
    </div>
  );
}
