// Builds the TV app's page into the Android project's assets (npm run tv:apk).
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL("./web", import.meta.url)),
  base: "./",
  build: {
    outDir: fileURLToPath(new URL("./android/app/src/main/assets/public", import.meta.url)),
    emptyOutDir: true,
    // TVs often keep an old WebView (Android 9 TVs ship Chrome 69-era ones)
    target: "chrome69",
    cssTarget: "chrome69",
  },
});
