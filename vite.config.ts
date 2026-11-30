import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: false },
  build: {
    rollupOptions: {
      // Mission Board stays at /, the Control Room (Sign-On, Desktop, Mobile) lives at /control-room/.
      input: {
        main: resolve(__dirname, "index.html"),
        controlRoom: resolve(__dirname, "control-room/index.html"),
      },
    },
  },
});
