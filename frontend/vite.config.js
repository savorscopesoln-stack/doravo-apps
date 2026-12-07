import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "url";

// This config only affects `vite dev` (local development).
// Production builds (`vite build`) are static files with no dev server,
// so the /api proxy below does nothing in production — that's why
// api.js and socket.js read VITE_API_URL / VITE_SOCKET_URL instead.
export default defineConfig({
  plugins: [react()],
  // Update 19: jsPDF's optional doc.html() helper imports html2canvas; the app never calls it, so the
  // import is pointed at a stub and the 200 KB library is neither built nor precached (applies to builds too).
  resolve: { alias: { html2canvas: fileURLToPath(new URL("./src/utils/stubs/html2canvas.js", import.meta.url)) } },
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true
      },
      // Uploaded profile photos are served by the backend at /uploads/...
      "/uploads": {
        target: "http://localhost:5000",
        changeOrigin: true
      }
    }
  }
});