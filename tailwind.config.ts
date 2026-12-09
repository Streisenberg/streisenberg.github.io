import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./content/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: "#05070f",
          raised: "#0b0f1d",
          high: "#131a2e",
        },
        paper: "#eeece6",
        mist: "#a6abba",
        fog: "#7d839b",
        line: "rgb(238 236 230 / 0.12)",
        // One colour per chapter, taken from fluorescence channels.
        channel: {
          violet: "#8f85ff",
          cyan: "#4fd5ea",
          green: "#46e0a4",
          gold: "#f2c866",
          orange: "#ff9d57",
          red: "#ff6470",
          magenta: "#df73ff",
          blue: "#6fa8ff",
        },
      },
      fontFamily: {
        serif: ["var(--font-serif)"],
        sans: ["var(--font-sans)"],
      },
      maxWidth: {
        page: "82rem",
        measure: "34rem",
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
