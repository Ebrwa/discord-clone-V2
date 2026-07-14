import type { Config } from "tailwindcss";

// Discord-like dark theme tokens (research.md §8). The app is dark-only —
// no light-mode toggle — so these are applied globally via index.css.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Named after their role in the layout, not their hue, so
        // components read as self-documenting (rail, sidebar, chat pane).
        rail: "#1e1f22",
        sidebar: "#2b2d31",
        chat: "#313338",
        "chat-hover": "#2e3035",
        accent: "#5865f2",
        "accent-hover": "#4752c4",
        danger: "#da373c",
        "text-muted": "#949ba4",
        "text-normal": "#dbdee1",
      },
    },
  },
  plugins: [],
} satisfies Config;
