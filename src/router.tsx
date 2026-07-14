import { createBrowserRouter, Navigate } from "react-router-dom";
import { useConvexAuth } from "convex/react";
import type { ReactNode } from "react";
import App from "./App";
import LoginPage from "./routes/LoginPage";
import SignupPage from "./routes/SignupPage";
import ServerPage from "./routes/ServerPage";
import ChannelView from "./routes/ChannelView";
import VoiceChannelView from "./routes/VoiceChannelView";
import DirectMessagePage from "./routes/DirectMessagePage";
import InviteLandingPage from "./routes/InviteLandingPage";

function RequireAuth({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center text-text-muted">
        Loading…
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center text-text-muted">
        Loading…
      </div>
    );
  }
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function HomePlaceholder() {
  return (
    <div className="flex h-full items-center justify-center text-text-muted">
      Select or create a server to get started.
    </div>
  );
}

export const router = createBrowserRouter([
  {
    path: "/login",
    element: (
      <PublicOnly>
        <LoginPage />
      </PublicOnly>
    ),
  },
  {
    path: "/signup",
    element: (
      <PublicOnly>
        <SignupPage />
      </PublicOnly>
    ),
  },
  {
    path: "/",
    element: (
      <RequireAuth>
        <App />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <HomePlaceholder /> },
      { path: "invite/:inviteCode", element: <InviteLandingPage /> },
      {
        path: "servers/:serverId",
        element: <ServerPage />,
        children: [
          {
            index: true,
            element: (
              <div className="flex h-full items-center justify-center text-text-muted">
                Select a channel.
              </div>
            ),
          },
          { path: "channels/:channelId", element: <ChannelView /> },
          { path: "voice/:channelId", element: <VoiceChannelView /> },
        ],
      },
      { path: "dm/:threadId", element: <DirectMessagePage /> },
    ],
  },
]);
