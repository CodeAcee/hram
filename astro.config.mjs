import { defineConfig } from "astro/config";

// GitHub Pages збирається окремо з --base /hram (див. .github/workflows/deploy.yml)
export default defineConfig({
  site: "https://codeacee.github.io",
  base: "/",
  build: { inlineStylesheets: "always" },
});
