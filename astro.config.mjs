import { defineConfig } from "astro/config";

export default defineConfig({
  output: "static",
  vite: {
    build: {
      // The CSP allows only scripts and images from our own files, so nothing may be
      // inlined into the HTML or turned into a data: URL, however small it is.
      assetsInlineLimit: 0,
    },
  },
});
