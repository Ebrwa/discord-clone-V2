import { Link, useRouteError } from "react-router-dom";

/**
 * Fallback for the data-dependent routes (a server, a DM). When a member
 * is removed from a server (FR-010) or the server is deleted (FR-031)
 * while they're viewing it, the reactive access-checked queries throw;
 * this catches that transition and offers a way back instead of crashing
 * the whole app. The server rail and user bar (parent shell) stay
 * mounted, and the rail reactively drops the lost server.
 */
export default function RouteError() {
  const error = useRouteError();
  const message =
    error instanceof Error ? error.message : "Something went wrong.";

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-text-muted">
      <p className="text-lg">This conversation is no longer available.</p>
      <p className="max-w-md text-center text-sm opacity-70">{message}</p>
      <Link
        to="/"
        className="rounded bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
      >
        Back to Direct Messages
      </Link>
    </div>
  );
}
