import type { APIRoute } from "astro";
/** Карта сайту: усі сторінки, крім кабінету */
export const GET: APIRoute = ({ site }) => {
  const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");
  const urls = Object.keys(import.meta.glob("./*.astro")).map((f) => f.slice(2, -6)).filter((n) => n !== "admin")
    .map((n) => `<url><loc>${new URL(base + (n === "index" ? "" : `${n}/`), site)}</loc></url>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>\n`);
};
