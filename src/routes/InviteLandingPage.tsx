import { useParams } from "react-router-dom";

/**
 * Accept-invite flow: resolves an invite code to a server and joins it.
 * Placeholder until User Story 1 (T025) wires serverMembers.joinByInvite.
 */
export default function InviteLandingPage() {
  const { inviteCode } = useParams();

  return (
    <div className="flex h-full items-center justify-center text-text-muted">
      Invite {inviteCode} — joining servers arrives in User Story 1.
    </div>
  );
}
