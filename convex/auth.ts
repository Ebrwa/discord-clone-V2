import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";
import { ConvexError } from "convex/values";

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    Password({
      // Store the display name on the users row atomically with account
      // creation (FR-002 / spec Acceptance Scenario 1) — the signup form
      // (src/routes/SignupPage.tsx) submits it as `name`. This avoids the
      // race a follow-up updateProfile mutation would have with the auth
      // token becoming available. Sign-in flows carry no `name` field, so
      // the profile falls back to email-only there.
      profile(params) {
        const name = typeof params.name === "string" ? params.name.trim() : "";
        if (name.length > 50) {
          throw new ConvexError("Display name must be 50 characters or fewer");
        }
        return {
          email: params.email as string,
          ...(name.length > 0 ? { name } : {}),
        };
      },
    }),
  ],
});
