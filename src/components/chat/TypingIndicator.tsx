import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { TypingScope } from "../../hooks/useTypingIndicator";

// Mirror of convex/typingIndicators.ts TYPING_WINDOW_MS. The server query
// filters stale rows, but a reactive query only re-runs on writes — so
// when someone just STOPS typing, no write ever arrives to clear it. The
// local tick below re-filters on lastTypingAt so the indicator expires
// visually within the same 5s window.
const TYPING_WINDOW_MS = 5_000;
const TICK_MS = 1_000;

export function TypingIndicator({ scope }: { scope: TypingScope }) {
  const typing = useQuery(api.typingIndicators.listForScope, scope);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);

  const active = (typing ?? []).filter(
    (t) => now - t.lastTypingAt < TYPING_WINDOW_MS,
  );

  if (active.length === 0) {
    // Reserve the line so the composer doesn't jump when it appears.
    return <div className="h-5 px-4 text-xs" />;
  }

  const names = active.map((t) => t.name ?? "Someone");
  const label =
    names.length === 1
      ? `${names[0]} is typing…`
      : names.length === 2
        ? `${names[0]} and ${names[1]} are typing…`
        : "Several people are typing…";

  return (
    <div className="h-5 px-4 text-xs italic text-text-muted">{label}</div>
  );
}
