// Приймає записку з сайту: перевірка, ліміт, збереження, сповіщення в Telegram
import { createClient } from "@supabase/supabase-js";
import { notice, validate } from "../_shared/note.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const secret = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}").default ?? env("SUPABASE_SERVICE_ROLE_KEY");
const db = createClient(env("SUPABASE_URL"), secret, { auth: { persistSession: false } });
const origins = (env("ALLOWED_ORIGINS") || "https://codeacee.github.io").split(",");
const admin = env("ADMIN_URL") || "https://codeacee.github.io/hram/admin/";
const MAX_BODY = 16_384;

/** Адресу не зберігаємо, лише HMAC із секретом сервера */
async function hash(ip: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(ip));
  return [...new Uint8Array(mac)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function telegram(text: string) {
  const token = env("TELEGRAM_BOT_TOKEN");
  const chat_id = env("TELEGRAM_CHAT_ID");
  if (!token || !chat_id) return;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id, text, link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) console.error("telegram", r.status);
  } catch (e) {
    // в тексті помилки може бути адреса з токеном, тому пишемо лише назву
    console.error("telegram", (e as Error).name);
  }
}

/** Читаємо не більше MAX_BODY, навіть якщо Content-Length бреше */
async function read(req: Request) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const c of req.body ?? []) {
    size += c.length;
    if (size > MAX_BODY) return null;
    chunks.push(c);
  }
  return new TextDecoder().decode(await new Blob(chunks as BlobPart[]).arrayBuffer());
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") ?? "";
  const known = origins.includes(origin);
  const headers: Record<string, string> = { "Content-Type": "application/json", Vary: "Origin" };
  if (known) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Headers"] = "content-type";
    headers["Access-Control-Allow-Methods"] = "POST";
  }
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, { error: "method" });
  if (!known) return reply(403, { error: "origin" });
  if (!req.headers.get("Content-Type")?.startsWith("application/json")) return reply(415, { error: "type" });

  const text = await read(req);
  if (text === null) return reply(413, { error: "size" });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: "json" });
  }
  // приховане поле заповнюють лише боти: удаємо успіх
  if (body?.website) return reply(200, { ok: true });

  const r = validate(body);
  if ("error" in r) return reply(422, r);

  const { note } = r;
  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "?";
  const { data, error } = await db.rpc("submit_note", {
    p_id: note.id, p_treba: note.treba, p_kind: note.kind, p_names: note.names,
    p_date: note.date, p_amount: note.amount, p_ip_hash: await hash(ip),
  });
  if (error) {
    // лише код: у тексті помилки можуть бути імена
    console.error("db", error.code);
    return reply(500, { error: "db" });
  }
  if (data === "limited") return reply(429, { error: "limit" });
  if (data === "ok") EdgeRuntime.waitUntil(telegram(notice(note, admin)));
  return reply(200, { ok: true });
});

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };
