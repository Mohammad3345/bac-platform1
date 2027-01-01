import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx,mdx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Cairo", "Tajawal", "Segoe UI", "system-ui", "sans-serif"],
        display: ["Tajawal", "Cairo", "system-ui", "sans-serif"],
      },
      colors: {
        brand: {
          50: "#eef7ff",
          100: "#d9edff",
          200: "#bce0ff",
          300: "#8ecdff",
          400: "#59b0ff",
          500: "#338efb",
          600: "#1d6ff0",
          700: "#1758dd",
          800: "#1948b2",
          900: "#1a3f8c",
          950: "#152a55",
        },
        gold: {
          400: "#f7c948",
          500: "#eab308",
          600: "#ca8a04",
        },
        ink: "#0f172a",
      },
      boxShadow: {
        card: "0 10px 30px -12px rgba(15, 23, 42, 0.18)",
        glow: "0 0 0 1px rgba(51,142,251,0.15), 0 18px 40px -18px rgba(29,111,240,0.45)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        pulseSoft: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.55" },
        },
      },
      animation: {
        "fade-up": "fade-up .35s ease-out both",
        "pulse-soft": "pulseSoft 1.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
