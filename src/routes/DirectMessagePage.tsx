import { useParams } from "react-router-dom";
import { usePaginatedQuery, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { MessageList } from "../components/chat/MessageList";
import { MessageComposer } from "../components/chat/MessageComposer";
import { TypingIndicator } from "../components/chat/TypingIndicator";
import { useCall } from "../hooks/useCall";
import { CallView } from "../components/calls/CallView";

const PAGE_SIZE = 30;

/**
 * 1:1 direct-message thread (T040). Reuses US1's MessageList/
 * MessageComposer/TypingIndicator (FR-022) and US2's useCall/CallView for
 * a DM video call (FR-029), all scoped to the thread instead of a channel.
 */
export default function DirectMessagePage() {
  const { threadId } = useParams<{ threadId: Id<"directMessageThreads"> }>();
  if (threadId === undefined) {
    return null;
  }
  return <DirectMessageInner threadId={threadId} />;
}

function DirectMessageInner({
  threadId,
}: {
  threadId: Id<"directMessageThreads">;
}) {
  const currentUser = useQuery(api.users.getCurrentUser);
  const threads = useQuery(api.directMessageThreads.listForCurrentUser);
  const editMessage = useMutation(api.directMessages.edit);
  const deleteMessage = useMutation(api.directMessages.deleteMessage);
  const call = useCall({ scopeType: "thread", scopeId: threadId });
  const {
    results: messages,
    status,
    loadMore,
  } = usePaginatedQuery(
    api.directMessages.list,
    { threadId },
    { initialNumItems: PAGE_SIZE },
  );

  const thread = threads?.find((t) => t._id === threadId);
  const otherName = thread?.otherUser.name ?? "Direct message";

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-rail px-4 py-3">
        <span className="font-semibold text-white">@ {otherName}</span>
        {call.active === null && (
          <button
            type="button"
            onClick={() => void call.join()}
            disabled={call.joining}
            className="rounded bg-success px-3 py-1 text-sm font-medium text-white hover:bg-success-hover disabled:opacity-50"
          >
            {call.joining ? "Starting…" : "📹 Video call"}
          </button>
        )}
      </header>
      {call.active !== null ? (
        <CallView call={call} />
      ) : (
        <>
          {call.error !== null && (
            <p className="px-4 py-2 text-sm text-danger">{call.error}</p>
          )}
          <MessageList
            messages={messages}
            currentUserId={currentUser?._id}
            canLoadMore={status === "CanLoadMore"}
            isLoadingMore={status === "LoadingMore"}
            onLoadMore={() => loadMore(PAGE_SIZE)}
            onEditMessage={(messageId, content) =>
              editMessage({
                messageId: messageId as Id<"directMessages">,
                content,
              })
            }
            onDeleteMessage={(messageId) =>
              deleteMessage({ messageId: messageId as Id<"directMessages"> })
            }
          />
          <TypingIndicator scope={{ scopeType: "thread", scopeId: threadId }} />
          <MessageComposer
            scope={{ scopeType: "thread", scopeId: threadId }}
            placeholder={`Message @${otherName}`}
          />
        </>
      )}
    </div>
  );
}
