import type { APIRoute } from "astro";
/** Діє лише в корені домену, тож на github.io/hram пошуковики його не бачать */
export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL(`${import.meta.env.BASE_URL.replace(/\/?$/, "/")}sitemap.xml`, site)}\n`);
