import { defineConfig } from "astro/config";
import { loadEnv } from "vite";

const { PUBLIC_SUPABASE_URL: api = "" } = loadEnv(process.env.NODE_ENV ?? "", process.cwd(), "PUBLIC_");

// GitHub Pages збирається окремо з --base /hram (див. .github/workflows/deploy.yml)
export default defineConfig({
  site: "https://codeacee.github.io",
  base: "/",
  build: { inlineStylesheets: "always" },
  security: {
    // чужий скрипт не запуститься і не відправить дані на сторонню адресу
    csp: {
      directives: [
        "default-src 'none'", `img-src 'self' data: ${api}`.trim(), "font-src https://fonts.gstatic.com",
        `connect-src 'self' ${api}`.trim(), "base-uri 'none'", "form-action 'none'", "object-src 'none'",
      ],
      styleDirective: { resources: ["'self'", "https://fonts.googleapis.com"] },
    },
  },
});
