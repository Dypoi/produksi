/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./web/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "Poppins", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["Poppins", "Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "Consolas", "monospace"],
      },
      colors: {
        studio: {
          950: "#0b0716",
          900: "#120c22",
          850: "#18112c",
          800: "#1f1738",
          700: "#2b2149",
          600: "#3d2f66",
        },
        accent: {
          DEFAULT: "#f5b544",
          soft: "#ffd580",
          violet: "#8b5cf6",
          cyan: "#22d3ee",
        },
      },
      boxShadow: {
        glow: "0 0 40px -10px rgba(139, 92, 246, 0.45)",
        amber: "0 8px 30px -8px rgba(245, 181, 68, 0.45)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.35s ease-out both",
        shimmer: "shimmer 2.2s linear infinite",
      },
    },
  },
  plugins: [],
};
