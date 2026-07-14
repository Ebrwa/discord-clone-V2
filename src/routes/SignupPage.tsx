import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthActions } from "@convex-dev/auth/react";

export default function SignupPage() {
  const { signIn } = useAuthActions();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const formData = new FormData(event.currentTarget);
    formData.set("flow", "signUp");
    try {
      // The display name travels with the signup form data; the Password
      // provider's profile() callback (convex/auth.ts) stores it on the
      // users row atomically with account creation, so the profile exists
      // the moment signup completes (FR-002, Acceptance Scenario 1).
      await signIn("password", formData);
      navigate("/");
    } catch {
      setError(
        "Could not create the account. Use a valid email and a password of at least 8 characters.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex h-full items-center justify-center">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-lg bg-sidebar p-8 shadow-xl"
      >
        <h1 className="mb-6 text-xl font-semibold text-white">
          Create an account
        </h1>
        {error && (
          <p className="mb-4 rounded bg-danger/20 p-2 text-sm text-red-300">
            {error}
          </p>
        )}
        <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
          Display name
        </label>
        <input
          name="name"
          type="text"
          required
          maxLength={50}
          autoComplete="nickname"
          className="mb-4 w-full rounded bg-rail p-2 text-text-normal outline-none focus:ring-2 focus:ring-accent"
        />
        <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
          Email
        </label>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className="mb-4 w-full rounded bg-rail p-2 text-text-normal outline-none focus:ring-2 focus:ring-accent"
        />
        <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
          Password
        </label>
        <input
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className="mb-6 w-full rounded bg-rail p-2 text-text-normal outline-none focus:ring-2 focus:ring-accent"
        />
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded bg-accent p-2 font-medium text-white hover:bg-accent-hover disabled:opacity-50"
        >
          {submitting ? "Creating account…" : "Sign up"}
        </button>
        <p className="mt-4 text-sm text-text-muted">
          Already have an account?{" "}
          <Link to="/login" className="text-accent hover:underline">
            Log in
          </Link>
        </p>
      </form>
    </div>
  );
}
