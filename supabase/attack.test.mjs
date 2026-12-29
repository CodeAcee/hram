// Перевірка захисту на ЛОКАЛЬНОМУ Supabase: npx supabase start && npm run test:attack
// Створює й видаляє записки та користувачів, тому на справжньому проєкті не запускається
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { randomUUID as uuid } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const env = JSON.parse(execSync("npx supabase status -o json", { stdio: ["ignore", "pipe", "ignore"] }).toString().replace(/^[^{]*/, ""));
const url = env.API_URL;
assert.match(url, /^http:\/\/(127\.0\.0\.1|localhost):/, "лише локально");
const pub = env.PUBLISHABLE_KEY ?? env.ANON_KEY;
const opt = { auth: { persistSession: false } };
const root = createClient(url, env.SECRET_KEY ?? env.SERVICE_ROLE_KEY, opt);
const anon = createClient(url, pub, opt);
const run = uuid().slice(0, 8);
let ip = 0;
const good = (x) => ({ id: uuid(), treba: "z", names: ["Івана"], amount: 0, agree: true, ...x });
const post = (body, headers = {}, method = "POST") => fetch(`${url}/functions/v1/submit-note`, {
  method, body: method === "GET" ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  headers: { "Content-Type": "application/json", Origin: "http://localhost:4321", "cf-connecting-ip": `${run}-${ip++}`, ...headers },
});
const results = [];
const test = async (name, fn) => {
  try { await fn(); results.push(true); console.log("ok   ", name); }
  catch (e) { results.push(false); console.log("FAIL ", name, "\n      ", e.message.split("\n").slice(0, 6).join("\n       ")); }
};
const denied = ({ data, error }) => assert.ok(error || !data?.length, `дозволено: ${JSON.stringify(data)}`);
const mine = [];
const sent = async (x) => { const b = good(x); mine.push(b.id); return [b, await post(b)]; };

// ---- форма ----
await test("звичайна записка зберігається, статус ставить сервер", async () => {
  const [b, r] = await sent({ amount: 200, payment_status: "paid", accepted: true, created_at: "2000-01-01", service_date: "2000-01-01" });
  assert.equal(r.status, 200, await r.text());
  const { data } = await root.from("notes").select().eq("id", b.id).single();
  assert.equal(data.payment_status, "pending");
  assert.equal(data.accepted, false);
  assert.ok(data.service_date > "2026");
});
await test("теги, SQL, посилання й невидимі знаки в іменах: 422", async () => {
  for (const n of ["<script>alert(1)</script>", "Івана'); drop table notes;--", "https://evil.example", "а\u202Eб", "\u0000", "=HYPERLINK()"]) {
    assert.equal((await post(good({ names: [n] }))).status, 422, n);
  }
});
await test("зламані типи й поля не валять сервер", async () => {
  for (const b of ["", "{", "null", "[]", "1", '{"__proto__":{"agree":true}}', JSON.stringify(good({ names: { length: 1e9 } })), JSON.stringify(good({ amount: 1e99 })), JSON.stringify(good({ treba: { $ne: "" } })), JSON.stringify(good({ treba: "s", kind: null }))]) {
    const s = (await post(b)).status;
    assert.ok(s === 400 || s === 422, `${b.slice(0, 40)}: ${s}`);
  }
});
await test("завеликий запит: 413", async () => assert.equal((await post("x".repeat(20_000))).status, 413));
await test("чужий сайт, чужий тип і GET відхиляються", async () => {
  const other = await post(good(), { Origin: "https://evil.example" });
  assert.equal(other.status, 403);
  assert.equal(other.headers.get("access-control-allow-origin") === "https://evil.example", false);
  assert.equal((await post(good(), { "Content-Type": "text/plain" })).status, 415);
  assert.equal((await post(null, {}, "GET")).status, 405);
});
await test("бот із заповненою пасткою: успіх для вигляду, у базі порожньо", async () => {
  const b = good({ website: "x" });
  assert.equal((await post(b)).status, 200);
  assert.equal((await root.from("notes").select().eq("id", b.id)).data.length, 0);
});
await test("повтор не створює другої записки й не змінює першу", async () => {
  const [b] = await sent();
  assert.equal((await post({ ...b, names: ["Зловмисника"] })).status, 200);
  const { data } = await root.from("notes").select().eq("id", b.id);
  assert.deepEqual(data.map((n) => n.names), [["Івана"]]);
});
await test("ліміт: 25 одночасних з однієї адреси, проходить рівно 10", async () => {
  const same = { "cf-connecting-ip": `${run}-flood` };
  const codes = await Promise.all(Array.from({ length: 25 }, () => { const b = good(); mine.push(b.id); return post(b, same).then((r) => r.status); }));
  assert.equal(codes.filter((c) => c === 200).length, 10, codes.join());
  assert.equal(codes.filter((c) => c === 429).length, 15, codes.join());
});
await test("адреса в базі лише у вигляді хеша", async () => {
  const { data } = await root.from("submit_log").select();
  assert.ok(data.length && data.every((x) => /^[0-9a-f]{32}$/.test(x.ip_hash)));
});

// ---- база без входу ----
const tables = ["notes", "note_days", "submit_log"];
const row = () => ({ id: uuid(), treba: "z", names: ["Х"], service_date: "2026-12-27" });
await test("публічний ключ: ні читати, ні писати, ні викликати submit_note", async () => {
  for (const t of tables) denied(await anon.from(t).select());
  denied(await anon.from("notes").insert(row()).select());
  denied(await anon.from("notes").update({ accepted: true }).eq("id", mine[0]).select());
  denied(await anon.from("notes").delete().eq("id", mine[0]).select());
  const rpc = await anon.rpc("submit_note", { p_id: uuid(), p_treba: "z", p_kind: null, p_names: ["Х"], p_date: "2026-12-27", p_amount: 0, p_ip_hash: "x" });
  assert.ok(rpc.error);
  assert.equal((await root.from("notes").select().eq("id", mine[0])).data.length, 1);
});
await test("самостійна реєстрація й анонімний вхід закриті", async () => {
  assert.ok((await anon.auth.signUp({ email: `${run}@x.example`, password: "Long-password-1" })).error);
  assert.ok((await anon.auth.signInAnonymously()).error);
});

// ---- вхід ----
const password = `Pw-${uuid()}`;
const users = [];
const login = async (who, meta) => {
  const email = `${who}-${run}@x.example`;
  const { data, error } = await root.auth.admin.createUser({ email, password, email_confirm: true, ...meta });
  assert.ifError(error);
  users.push(data.user.id);
  const c = createClient(url, pub, opt);
  assert.ifError((await c.auth.signInWithPassword({ email, password })).error);
  return c;
};
await test("вхід без ролі staff нічого не дає, навіть якщо вписати роль собі", async () => {
  const c = await login("guest", { user_metadata: { role: "staff" } });
  await c.auth.updateUser({ data: { role: "staff", app_metadata: { role: "staff" } } });
  await c.auth.refreshSession();
  for (const t of tables) denied(await c.from(t).select());
  denied(await c.from("notes").delete().eq("id", mine[0]).select());
  denied(await c.from("note_days").insert({ note_id: mine[0], day: "2026-12-27" }).select());
});
await test("неправильний пароль: однакова відповідь для наявної й вигаданої пошти", async () => {
  const a = await anon.auth.signInWithPassword({ email: `guest-${run}@x.example`, password: "wrong-password-1" });
  const b = await anon.auth.signInWithPassword({ email: `nobody-${run}@x.example`, password: "wrong-password-1" });
  assert.ok(a.error && b.error);
  assert.equal(a.error.message, b.error.message);
});
await test("staff: читає, відмічає, скасовує; імена й суму змінити не може", async () => {
  const c = await login("staff", { app_metadata: { role: "staff" } });
  const id = mine[0];
  assert.equal((await c.from("notes").select("id,note_days(day)").eq("id", id)).data.length, 1);
  assert.equal((await c.from("notes").update({ accepted: true, payment_status: "paid" }).eq("id", id).select("id")).data?.length, 1);
  for (const patch of [{ names: ["Х"] }, { amount: 1 }, { service_date: "2020-01-01" }]) assert.ok((await c.from("notes").update(patch).eq("id", id)).error);
  assert.ok((await c.from("notes").insert(row())).error);
  const day = { note_id: id, day: "2026-12-27" };
  for (let i = 0; i < 2; i++) assert.ifError((await c.from("note_days").upsert([day], { ignoreDuplicates: true })).error);
  assert.equal((await c.from("note_days").select().eq("note_id", id)).data.length, 1);
  assert.ifError((await c.from("note_days").delete().eq("note_id", id)).error);
  assert.equal((await c.from("notes").delete().eq("id", id).select("id")).data?.length, 1);
  denied(await c.from("submit_log").select());
});

// ---- життя храму ----
const jpg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" });
const file = () => `${uuid()}.jpg`;
await test("новини: читають усі, пише й видаляє лише staff", async () => {
  const guest = await login("guest2", {});
  const staff = await login("staff2", { app_metadata: { role: "staff" } });
  for (const c of [anon, guest]) {
    assert.ok((await c.from("posts").insert({ title: "Злам" })).error);
    assert.ok((await c.storage.from("life").upload(file(), jpg)).error);
  }
  const name = file();
  assert.ifError((await staff.storage.from("life").upload(name, jpg)).error);
  const title = `Новина ${run}`;
  assert.ifError((await staff.from("posts").insert({ title, photos: [name] })).error);
  const { data } = await anon.from("posts").select().eq("title", title);
  assert.equal(data.length, 1);
  const { id } = data[0];
  for (const c of [anon, guest]) {
    denied(await c.from("posts").delete().eq("id", id).select());
    denied(await c.from("posts").update({ title: "Злам" }).eq("id", id).select());
    denied(await c.storage.from("life").remove([name]));
    denied(await c.storage.from("life").list());
  }
  assert.equal((await fetch(`${url}/storage/v1/object/public/life/${name}`)).status, 200);
  // прихована новина зникає для всіх, крім працівника; решту полів змінити не можна
  for (const c of [anon, guest]) denied(await c.from("posts").update({ hidden: true }).eq("id", id).select("id"));
  assert.equal((await staff.from("posts").update({ hidden: true }).eq("id", id).select("id")).data.length, 1);
  for (const c of [anon, guest]) {
    assert.equal((await c.from("posts").select().eq("id", id)).data.length, 0);
    denied(await c.from("posts").update({ hidden: false }).eq("id", id).select("id"));
  }
  assert.equal((await staff.from("posts").select().eq("id", id)).data.length, 1);
  assert.ok((await staff.from("posts").update({ title: "Х" }).eq("id", id)).error);
  assert.equal((await staff.from("posts").update({ hidden: false }).eq("id", id).select("id")).data.length, 1);
  assert.equal((await anon.from("posts").select().eq("id", id)).data.length, 1);
  for (const bad of [{ title: " " }, { title: "а".repeat(121) }, { title: "x", body: "а".repeat(5001) }, { title: "x", photos: ["../notes.jpg"] }, { title: "x", photos: ["https://evil.example/1.jpg"] }, { title: "x", photos: Array.from({ length: 11 }, file) }, { title: "x", created_at: "2000-01-01" }]) {
    assert.ok((await staff.from("posts").insert(bad)).error, JSON.stringify(bad).slice(0, 60));
  }
  assert.ok((await staff.storage.from("life").upload(`${uuid()}.svg`, new Blob(["<svg/>"], { type: "image/svg+xml" }))).error);
  assert.equal((await staff.from("posts").delete().eq("id", id).select("id")).data.length, 1);
  assert.equal((await staff.storage.from("life").remove([name])).data.length, 1);
});

// ---- строк зберігання ----
const sql = (q) => execSync("docker exec -i supabase_db_hram psql -U postgres -v ON_ERROR_STOP=1 -qtA", { input: q }).toString().trim();
await test("прочитана записка зникає за добу, непрочитана й сорокоуст лишаються", async () => {
  const [old, fresh, unread, soro, past] = Array.from({ length: 5 }, uuid);
  mine.push(old, fresh, unread, soro, past);
  sql(`insert into public.notes (id, treba, kind, names, service_date) values
      ('${old}','z',null,'{Х}',current_date-3), ('${fresh}','z',null,'{Х}',current_date-3), ('${unread}','u',null,'{Х}',current_date-60),
      ('${soro}','s','z','{Х}',current_date-30), ('${past}','s','u','{Х}',current_date-45);
    insert into public.note_days values ('${old}',current_date-2,now()-interval '25 hours'), ('${fresh}',current_date,now()-interval '1 hour'), ('${soro}',current_date-9,now()-interval '9 days');`);
  assert.ok((await anon.rpc("purge_notes")).error);
  sql("select public.purge_notes()");
  const { data } = await root.from("notes").select("id").in("id", [old, fresh, unread, soro, past]);
  assert.deepEqual(data.map((n) => n.id).sort(), [fresh, unread, soro].sort());
  assert.equal(sql("select count(*) from cron.job where jobname='purge-notes' and active"), "1");
});

// прибираємо за собою
execSync(`docker exec -i supabase_db_hram psql -U postgres -v ON_ERROR_STOP=1 -c "delete from public.notes where id = any('{${mine.join()}}'); delete from public.submit_log;"`, { stdio: "ignore" });
for (const id of users) await root.auth.admin.deleteUser(id);
console.log(`${results.filter(Boolean).length}/${results.length}`);
process.exit(results.every(Boolean) ? 0 : 1);
