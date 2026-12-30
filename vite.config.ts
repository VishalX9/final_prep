import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";
export default defineConfig({
  plugins: [tailwind()],
  server: {
    fs: {
      deny: [
        "**/server/**",
        "**/build/**",
        "**/tests/**",
        "**/drizzle/**",
        "**/.env*",
        "**/.git/**",
      ],
    },
  },
});
