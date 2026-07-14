import { useEffect } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";

// Presence heartbeat interval (research.md §4). The server treats a user
// as online while the last heartbeat is < 30s old, so 10s gives three
// missed beats of slack before a user flips to offline.
const HEARTBEAT_INTERVAL_MS = 10_000;

/**
 * Write-side liveness signal: beats presence.heartbeat while the app is
 * open. Every presence *read* stays a reactive useQuery subscription
 * (constitution Principle II) — this hook never polls for data.
 */
export function usePresenceHeartbeat(enabled: boolean) {
  const heartbeat = useMutation(api.presence.heartbeat);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    void heartbeat();
    const intervalId = setInterval(() => {
      void heartbeat();
    }, HEARTBEAT_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [enabled, heartbeat]);
}
