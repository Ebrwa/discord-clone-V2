import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, query } from "./_generated/server";
import { requireUser, sharesContextWith } from "./lib/authz";

export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    // Public by design (contracts/users-auth.md): returns null instead of
    // throwing so the UI can detect the logged-out state.
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return null;
    }
    const user = await ctx.db.get(userId);
    if (user === null) {
      return null;
    }
    return { _id: user._id, name: user.name, image: user.image };
  },
});

export const updateProfile = mutation({
  args: {
    name: v.optional(v.string()),
    image: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const patch: { name?: string; image?: string } = {};
    if (args.name !== undefined) {
      const name = args.name.trim();
      if (name.length === 0) {
        throw new Error("Display name cannot be empty");
      }
      if (name.length > 50) {
        throw new Error("Display name must be 50 characters or fewer");
      }
      patch.name = name;
    }
    if (args.image !== undefined) {
      patch.image = args.image;
    }
    await ctx.db.patch(userId, patch);
  },
});

export const getProfiles = query({
  args: { userIds: v.array(v.id("users")) },
  handler: async (ctx, args) => {
    // FR-003 scoping: only IDs sharing a server/DM/call with the caller
    // are returned; the rest are silently dropped (contracts/users-auth.md).
    const allowedIds = await sharesContextWith(ctx, args.userIds);
    const profiles = [];
    for (const userId of allowedIds) {
      const user = await ctx.db.get(userId);
      if (user !== null) {
        profiles.push({ _id: user._id, name: user.name, image: user.image });
      }
    }
    return profiles;
  },
});
