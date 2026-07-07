import { io } from "socket.io-client";

/**
 * Connects to Frappe's realtime (socket.io) server on the site namespace.
 * Same-origin in both dev (Vite proxies /socket.io -> :9001) and prod
 * (nginx routes /socket.io to the node process).
 *
 * Returns a handle:
 *   on(fn)      subscribe to "restaurant_pos:update" events; returns unsubscribe
 *   connected() whether the socket is currently live (drives poll fallback)
 *   close()     tear down
 */
export function createRealtime(site) {
  const listeners = new Set();
  let live = false;

  const socket = io(`/${site}`, {
    path: "/socket.io",
    withCredentials: true,
    transports: ["websocket", "polling"],
    reconnectionDelayMax: 10000,
  });

  socket.on("connect", () => {
    live = true;
  });
  socket.on("disconnect", () => {
    live = false;
  });
  socket.on("connect_error", () => {
    live = false; // callers fall back to polling; socket keeps retrying
    console.warn("[rt] connect_error:", err.message);
  });

  socket.on("restaurant_pos:update", (data) => {
    listeners.forEach((fn) => fn(data || {}));
  });

  return {
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    connected: () => live,
    close: () => socket.close(),
  };
}