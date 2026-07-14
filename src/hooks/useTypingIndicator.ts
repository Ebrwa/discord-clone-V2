import { useCallback, useRef } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

// At most one setTyping write per this interval while the user keeps
// typing (contracts/channels-messages.md: "client-debounced (~2s)"). The
// server-side 5s staleness window means the indicator survives the gaps.
const TYPING_THROTTLE_MS = 2_000;

export type TypingScope =
  | { scopeType: "channel"; scopeId: Id<"channels"> }
  | { scopeType: "thread"; scopeId: Id<"directMessageThreads"> };

/**
 * Returns an onTyping() callback for the composer to call on each
 * keystroke; throttles the underlying typingIndicators.setTyping writes.
 */
export function useTypingIndicator(scope: TypingScope) {
  const setTyping = useMutation(api.typingIndicators.setTyping);
  const lastSentAtRef = useRef(0);

  return useCallback(() => {
    const now = Date.now();
    if (now - lastSentAtRef.current < TYPING_THROTTLE_MS) {
      return;
    }
    lastSentAtRef.current = now;
    void setTyping(scope);
  }, [scope, setTyping]);
}
