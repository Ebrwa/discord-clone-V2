import { useParams } from "react-router-dom";
import { usePaginatedQuery, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { MessageList } from "../components/chat/MessageList";
import { MessageComposer } from "../components/chat/MessageComposer";
import { TypingIndicator } from "../components/chat/TypingIndicator";

const PAGE_SIZE = 30;

/**
 * Text-channel pane: reactive newest-first paginated feed (the head page
 * live-updates — no polling), composer, and typing indicator (T023).
 */
export default function ChannelView() {
  const { serverId, channelId } = useParams<{
    serverId: Id<"servers">;
    channelId: Id<"channels">;
  }>();
  const currentUser = useQuery(api.users.getCurrentUser);
  const channels = useQuery(
    api.channels.listForServer,
    serverId !== undefined ? { serverId } : "skip",
  );
  const editMessage = useMutation(api.messages.edit);
  const deleteMessage = useMutation(api.messages.deleteMessage);
  const {
    results: messages,
    status,
    loadMore,
  } = usePaginatedQuery(
    api.messages.list,
    channelId !== undefined ? { channelId } : "skip",
    { initialNumItems: PAGE_SIZE },
  );

  if (channelId === undefined) {
    return null;
  }
  const channel = channels?.find((c) => c._id === channelId);

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-rail px-4 py-3 font-semibold text-white">
        # {channel?.name ?? "…"}
      </header>
      <MessageList
        messages={messages}
        currentUserId={currentUser?._id}
        canLoadMore={status === "CanLoadMore"}
        isLoadingMore={status === "LoadingMore"}
        onLoadMore={() => loadMore(PAGE_SIZE)}
        onEditMessage={(messageId, content) =>
          editMessage({ messageId: messageId as Id<"messages">, content })
        }
        onDeleteMessage={(messageId) =>
          deleteMessage({ messageId: messageId as Id<"messages"> })
        }
      />
      <TypingIndicator scope={{ scopeType: "channel", scopeId: channelId }} />
      <MessageComposer
        scope={{ scopeType: "channel", scopeId: channelId }}
        placeholder={`Message #${channel?.name ?? ""}`}
      />
    </div>
  );
}
