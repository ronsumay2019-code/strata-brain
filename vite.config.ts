import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    react(),
    {
      // On the public production build, / is the website: give it the website's title, not the Control Room's.
      name: "public-root-title",
      transformIndexHtml(html) {
        if (process.env.VITE_STRATA_ENV !== "production") return html;
        return html
          .replace("<title>Strata Brain Control Room</title>", "<title>I Am Strata · Strata Brain</title>")
          .replace('<meta name="color-scheme" content="dark light" />', '<meta name="color-scheme" content="dark" />');
      },
    },
  ],
  server: { port: 5173, strictPort: false },
  build: {
    rollupOptions: {
      // / (see src/boot.ts), the public website at /website/, and Sign-On at /control-room/.
      // A production build leaves out Sign-On: the Control Room is private, on the Dev/Test address only.
      input: {
        main: resolve(__dirname, "index.html"),
        website: resolve(__dirname, "website/index.html"),
        ...(process.env.VITE_STRATA_ENV === "production" ? {} : { controlRoom: resolve(__dirname, "control-room/index.html") }),
      },
    },
  },
});
