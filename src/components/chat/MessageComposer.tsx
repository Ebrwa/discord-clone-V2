import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import {
  useTypingIndicator,
  type TypingScope,
} from "../../hooks/useTypingIndicator";

/**
 * Message input shared by channels and DMs: sends on Enter (FR-015/FR-022)
 * and emits throttled typing signals while composing (FR-020). The scope
 * selects which send mutation runs; the send mutation itself clears the
 * sender's typing row server-side.
 */
export function MessageComposer({
  scope,
  placeholder,
}: {
  scope: TypingScope;
  placeholder: string;
}) {
  const sendChannelMessage = useMutation(api.messages.send);
  const sendDirectMessage = useMutation(api.directMessages.send);
  const onTyping = useTypingIndicator(scope);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleSend() {
    const content = draft.trim();
    if (content.length === 0) {
      return;
    }
    setError(null);
    // Clear optimistically so fast typists aren't blocked on the round
    // trip; restore the draft if the send fails.
    setDraft("");
    try {
      if (scope.scopeType === "channel") {
        await sendChannelMessage({ channelId: scope.scopeId, content });
      } else {
        await sendDirectMessage({ threadId: scope.scopeId, content });
      }
    } catch {
      setDraft(content);
      setError("Could not send the message. Try again.");
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void handleSend();
      }}
      className="px-4 pb-4"
    >
      {error && <p className="pb-1 text-xs text-danger">{error}</p>}
      <input
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          if (e.target.value.length > 0) {
            onTyping();
          }
        }}
        placeholder={placeholder}
        aria-label="Message"
        maxLength={4000}
        className="w-full rounded-lg bg-chat-hover p-3 text-sm text-text-normal outline-none placeholder:text-text-muted focus:ring-2 focus:ring-accent"
      />
    </form>
  );
}
