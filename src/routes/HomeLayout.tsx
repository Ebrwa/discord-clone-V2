import { Outlet } from "react-router-dom";
import { DirectMessageList } from "../components/layout/DirectMessageList";

/**
 * Home area layout: the DM conversation list beside the routed main pane
 * (a placeholder at "/", a DirectMessagePage at "/dm/:threadId").
 */
export default function HomeLayout() {
  return (
    <div className="flex h-full">
      <DirectMessageList />
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
