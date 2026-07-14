import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";

/**
 * Accept-invite flow (FR-006): resolves the code via
 * serverMembers.joinByInvite and lands the user in the server. The
 * mutation is a no-op for existing members, so the StrictMode-guarded
 * single attempt below is safe to repeat across visits.
 */
export default function InviteLandingPage() {
  const { inviteCode } = useParams<{ inviteCode: string }>();
  const joinByInvite = useMutation(api.serverMembers.joinByInvite);
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const attemptedRef = useRef(false);

  useEffect(() => {
    if (attemptedRef.current || inviteCode === undefined) {
      return;
    }
    attemptedRef.current = true;
    joinByInvite({ inviteCode })
      .then(({ serverId }) => navigate(`/servers/${serverId}`, { replace: true }))
      .catch(() =>
        setError(
          "This invite link is invalid or has been revoked. Ask the server owner for a new one.",
        ),
      );
  }, [inviteCode, joinByInvite, navigate]);

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-text-muted">
      {error === null ? (
        <p>Joining server…</p>
      ) : (
        <>
          <p>{error}</p>
          <Link to="/" className="text-accent hover:underline">
            Back to the app
          </Link>
        </>
      )}
    </div>
  );
}
