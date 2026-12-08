import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// The plugin that turns the website into an installable app (PWA)
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: [
        "icon.svg",
        "favicon.ico",
        "apple-touch-icon-180x180.png",
      ],
      devOptions: { enabled: true },
      manifest: {
        id: "/",
        scope: "/",
        name: "DD Investment",
        short_name: "DD Investment",
        description: "Simple stock taking for the shop",
        theme_color: "#fff8e6",
        background_color: "#fff8e6",
        // standalone = opens full screen like a real app, with no browser bar
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          // maskable = the phone may cut it into a circle or rounded square
          {
            src: "maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      // "@/" means the src folder
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // host: true lets a phone on the same Wi-Fi open the app from your computer
  server: { host: true },
});
