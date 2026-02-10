module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"] ,
  theme: {
    extend: {
      colors: {
        primary: "#E00000",
        dark: "#0B0F19",
        surface: "#FFFFFF",
        background: "#F6F8FB",
        card: "#FFFFFF",
        border: "#E5E7EB",
        textPrimary: "#1F2937",
        textMuted: "#6B7280",
        accent: "#E00000",
      },
      fontFamily: {
        display: ["'Space Grotesk'", "sans-serif"],
        body: ["'IBM Plex Sans'", "sans-serif"],
      },
      transitionDuration: {
        200: "200ms",
        300: "300ms",
      },
    },
  },
  plugins: [],
};
