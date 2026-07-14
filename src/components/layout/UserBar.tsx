import { useState } from "react";
import { useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "../../../convex/_generated/api";
import { ProfileSettingsModal } from "../settings/ProfileSettingsModal";

/** Bottom bar of the app shell: current user identity + profile settings + logout. */
export function UserBar() {
  const user = useQuery(api.users.getCurrentUser);
  const { signOut } = useAuthActions();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="flex items-center gap-2 bg-rail px-3 py-2">
      {user?.image ? (
        <img
          src={user.image}
          alt=""
          className="h-8 w-8 rounded-full object-cover"
        />
      ) : (
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white">
          {(user?.name ?? "?").charAt(0).toUpperCase()}
        </div>
      )}
      <span className="min-w-0 flex-1 truncate text-sm font-medium">
        {user?.name ?? "…"}
      </span>
      <button
        type="button"
        onClick={() => setSettingsOpen(true)}
        className="rounded px-2 py-1 text-xs text-text-muted hover:bg-chat-hover hover:text-text-normal"
      >
        Settings
      </button>
      <button
        type="button"
        onClick={() => void signOut()}
        className="rounded px-2 py-1 text-xs text-text-muted hover:bg-chat-hover hover:text-text-normal"
      >
        Log out
      </button>
      {settingsOpen && (
        <ProfileSettingsModal onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}
