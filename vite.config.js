import { defineConfig } from "vite"
import vue from "@vitejs/plugin-vue"
import { pageFiles } from "./vue/pages/pageFiles.js"

// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
  // Express serves the production build from /dist/.
  base: command === "build" ? "/dist/" : "/",
  plugins: [vue()],
  build: {
    manifest: true,
    rollupOptions: {
      // SSR resolves pages by source path, even when another page imports them.
      input: [
        "/vue/main.js",
        ...new Set(Object.values(pageFiles).map(file => `/vue/pages/${file}`)),
      ],
    },
  },
}))
