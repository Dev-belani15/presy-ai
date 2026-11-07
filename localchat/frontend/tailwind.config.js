export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#12151c",
        panel: "#171b24",
        raised: "#1e2330",
        hairline: "#262b38",
        paper: "#e9e6df",
        muted: "#9a9fae",
        amber: "#d4a54a",
        amberSoft: "rgba(212,165,74,0.12)",
        clay: "#d9694f",
        claySoft: "rgba(217,105,79,0.12)",
      },
      fontFamily: {
        serif: ["ui-serif", "Georgia", "Cambria", "Times New Roman", "serif"],
      },
    },
  },
  plugins: [],
};
