import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  envDir: "..",
  server: {
    host: "127.0.0.1",
    port: Number(process.env.FRONTEND_PORT) || 5174,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom", "axios"],
          "vendor-bootstrap": ["bootstrap"],
          "vendor-charts": ["chart.js", "react-chartjs-2"],
        },
      },
    },
  },
});
