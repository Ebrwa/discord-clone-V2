import { useState } from "react";
import { NavLink } from "react-router-dom";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { CreateServerModal } from "../servers/CreateServerModal";

/** Left rail: one circle per server the user belongs to, plus create. */
export function ServerRail() {
  const servers = useQuery(api.servers.listForCurrentUser) ?? [];
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <>
      <NavLink
        to="/"
        end
        title="Direct messages"
        className={({ isActive }) =>
          `flex h-12 w-12 items-center justify-center rounded-3xl text-lg transition-all hover:rounded-2xl ${
            isActive
              ? "rounded-2xl bg-accent text-white"
              : "bg-chat text-text-normal hover:bg-accent hover:text-white"
          }`
        }
      >
        🏠
      </NavLink>
      <div className="h-0.5 w-8 rounded bg-sidebar" />
      {servers.map((server) => (
        <NavLink
          key={server._id}
          to={`/servers/${server._id}`}
          title={server.name}
          className={({ isActive }) =>
            `flex h-12 w-12 items-center justify-center overflow-hidden transition-all ${
              isActive
                ? "rounded-2xl bg-accent text-white"
                : "rounded-3xl bg-chat text-text-normal hover:rounded-2xl hover:bg-accent hover:text-white"
            }`
          }
        >
          {server.imageUrl ? (
            <img
              src={server.imageUrl}
              alt={server.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="text-sm font-semibold">
              {server.name.charAt(0).toUpperCase()}
            </span>
          )}
        </NavLink>
      ))}
      <button
        type="button"
        title="Create a server"
        onClick={() => setCreateOpen(true)}
        className="flex h-12 w-12 items-center justify-center rounded-3xl bg-chat text-xl text-green-400 transition-all hover:rounded-2xl hover:bg-green-500 hover:text-white"
      >
        +
      </button>
      {createOpen && <CreateServerModal onClose={() => setCreateOpen(false)} />}
    </>
  );
}
