import {
  defineConfig,
  minimal2023Preset,
} from "@vite-pwa/assets-generator/config";

export default defineConfig({
  preset: {
    // Start from the standard set of icons
    ...minimal2023Preset,
    // The edges of the Android and iPhone icons are gold, not white
    maskable: {
      ...minimal2023Preset.maskable,
      resizeOptions: { background: "#fbbf24" },
    },
    apple: {
      ...minimal2023Preset.apple,
      resizeOptions: { background: "#fbbf24" },
    },
  },
  // The one picture everything is made from
  images: ["public/icon.svg"],
});
