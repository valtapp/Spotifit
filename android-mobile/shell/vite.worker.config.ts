import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = fileURLToPath(new URL(".", import.meta.url));

// bundles the YouTube worker for the Android assets (see build-apk.sh)
export default defineConfig({
  root: here,
  build: {
    outDir: "dist",
    emptyOutDir: true,
    minify: true,
    target: "chrome110",
    lib: {
      entry: `${here}youtube-worker.ts`,
      formats: ["iife"],
      name: "SpotifitYoutubeWorker",
      fileName: () => "youtube-worker.js",
    },
  },
});
