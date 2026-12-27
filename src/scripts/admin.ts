import { createClient } from "@supabase/supabase-js";
import { treby } from "../data/treby";
import { SOROK, addDays, dayNumber, isDead, isDone, isDue, today, type Note } from "../data/notes";
import { examples } from "../data/examples";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const date = $("day");
const search = $("search");
const treba = $<HTMLSelectElement>("treba");
const list = $<HTMLTableElement>("list");
const btn = (id: string) => $<HTMLButtonElement>(id);

const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_KEY: key } = import.meta.env;
/** Без ключів кабінет показує вигадані приклади */
const db = url && key ? createClient(url, key) : null;

const HISTORY = 90;
let notes: Note[] = db ? [] : examples;
let from = "";
let busy = false;

const pay = { none: "Без пожертви", pending: "Очікує оплати", paid: "Оплачена" };
const human = (day: string, year = true) =>
  new Date(`${day}T00:00`).toLocaleDateString("uk", { day: "numeric", month: "long", ...(year && { year: "numeric" }) });

// ---------- дані ----------

async function load() {
  if (!db) return render();
  const start = addDays(date.value && date.value < today() ? date.value : today(), -HISTORY);
  const all: Note[] = [];
  // сервер віддає до 1000 рядків: читаємо сторінками, щоб жодна записка не загубилася
  for (let i = 0; ; i += 1000) {
    const { data, error } = await db.from("notes")
      .select("id,treba,kind,names,service_date,amount,payment_status,accepted,note_days(day)")
      .gte("service_date", start).order("service_date").order("id").range(i, i + 999);
    if (error) return say("Не вдалося оновити список. Перевірте інтернет.", true);
    all.push(...data.map(({ note_days, ...n }) => ({ ...n, done: note_days.map((d) => d.day as string) }) as Note));
    if (data.length < 1000) break;
  }
  notes = all;
  from = start;
  render();
}

/** Зберегти на сервері й лише потім показати на екрані */
async function save(query: (() => PromiseLike<{ error: unknown; data?: unknown[] | null }>) | null, apply: () => void, focus?: string) {
  if (busy) return;
  busy = true;
  list.setAttribute("aria-busy", "true");
  const { error, data } = db && query ? await query() : { error: null, data: undefined };
  busy = false;
  list.removeAttribute("aria-busy");
  // порожня відповідь означає, що запис уже видалили або немає прав
  if (error || (data && !data.length)) {
    say("Не вдалося зберегти. Спробуйте ще раз.", true);
    return load();
  }
  say("");
  apply();
  render();
  if (focus) list.querySelector<HTMLElement>(`[data-id="${focus}"] button`)?.focus();
}

const mark = (some: Note[], day: string, focus?: string) =>
  save(() => db!.from("note_days").upsert(some.map((n) => ({ note_id: n.id, day })), { ignoreDuplicates: true }),
    () => some.forEach((n) => n.done.push(day)), focus);

const unmark = (n: Note, day: string) =>
  save(() => {
    const q = db!.from("note_days").delete().eq("note_id", n.id);
    return n.treba === "s" ? q.eq("day", day) : q;
  }, () => { n.done = n.treba === "s" ? n.done.filter((d) => d !== day) : []; }, n.id);

const change = (n: Note, patch: Partial<Pick<Note, "accepted" | "payment_status">>) =>
  save(() => db!.from("notes").update(patch).eq("id", n.id).select("id"), () => Object.assign(n, patch), n.id);

const remove = (n: Note) =>
  save(() => db!.from("notes").delete().eq("id", n.id).select("id"), () => { notes = notes.filter((x) => x !== n); });

// ---------- вигляд ----------

function say(text: string, bad = false) {
  $("msg").textContent = text;
  $("msg").classList.toggle("bad", bad);
}

// усе через textContent: імена вводять сторонні люди
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", ...kids: (Node | string)[]) {
  const e = document.createElement(tag);
  e.className = cls;
  e.append(...kids);
  return e;
}
function button(text: string, cls: string, label: string, click: () => void) {
  const b = el("button", cls, text);
  b.type = "button";
  b.setAttribute("aria-label", label);
  b.addEventListener("click", click);
  return b;
}

function row(n: Note, day: string) {
  const who = n.names.join(", ");
  const soro = n.treba === "s";
  const done = isDone(n, day);
  const finished = day ? done : n.done.length >= (soro ? SOROK : 1);

  const names = el("td", "names", who);
  if (soro) names.append(el("small", "", day ? `день ${dayNumber(n, day)} із ${SOROK}` : `виконано ${n.done.length} із ${SOROK}`));
  if (!day) names.append(el("small", "", `${soro ? "з " : ""}${human(n.service_date)}`));
  else if (!soro && n.service_date < day) names.append(el("small", "late", `не прочитана з ${human(n.service_date, false)}`));

  const [state, color] = finished ? ["Виконана", "ok"] : n.accepted ? ["Прийнята до виконання", "taken"] : ["Нова", "new"];
  const acts = el("td", "acts");
  // наперед не відмічаємо: цей день ще не настав
  if (day && day <= today()) {
    acts.append(done
      ? button("Скасувати", "btn alt", `Скасувати виконання: ${who}`, () => unmark(n, day))
      : button("Виконано", "btn", `Виконано: ${who}`, () => mark([n], day, n.id)));
  }
  const tr = el("tr", done && day ? "is-done" : "");
  const more = el("details", "more", el("summary", "", "Ще"));
  const menu = el("div", "");
  if (!n.accepted && !finished) menu.append(button("Прийняти", "", `Прийняти до виконання: ${who}`, () => change(n, { accepted: true })));
  if (n.amount) {
    const paid = n.payment_status === "paid";
    menu.append(button(paid ? "Скасувати оплату" : "Оплату отримано", "", `${paid ? "Скасувати оплату" : "Оплату отримано"}: ${who}`,
      () => change(n, { payment_status: paid ? "pending" : "paid" })));
  }
  menu.append(
    button("Друкувати", "", `Друкувати записку: ${who}`, () => {
      tr.classList.add("only");
      tr.parentElement!.classList.add("has-only");
      list.classList.add("one");
      window.print();
    }),
    button("Видалити", "danger", `Видалити записку: ${who}`, () => {
      if (confirm(`Видалити записку «${who}» назавжди?`)) remove(n);
    }),
  );
  more.append(menu);
  acts.append(more);

  tr.dataset.id = n.id;
  tr.append(
    names,
    el("td", "sum", n.amount ? `${n.amount} грн` : "", el("small", n.payment_status, pay[n.payment_status])),
    el("td", "state", el("span", `chip ${color}`, state)),
    acts,
  );
  return tr;
}

function render() {
  const day = date.value;
  const now = today();
  const q = search.value.trim().toLocaleLowerCase("uk");
  const all = notes.filter((n) => !day || isDue(n, day, now));
  const shown = all.filter((n) =>
    (!treba.value || n.treba === treba.value) &&
    (!q || n.names.some((x) => x.toLocaleLowerCase("uk").includes(q))));

  $("head").textContent = !day ? "Усі записки" : day === now ? `Сьогодні, ${human(day, false)}` : `Записки на ${human(day)}`;
  const count = all.filter((n) => isDone(n, day)).length;
  $("total").textContent = String(all.length);
  $("count").textContent = day ? String(count) : String(all.filter((n) => n.done.length).length);
  $("fresh").textContent = String(all.filter((n) => !n.accepted && !n.done.length).length);
  $("wait").textContent = String(all.filter((n) => n.payment_status === "pending").length);
  const bar = $<HTMLProgressElement>("bar");
  bar.hidden = !day || !all.length;
  bar.max = all.length || 1;
  bar.value = count;
  $("left").textContent = shown.length ? (day ? "" : `Показано записки, подані з ${human(from || addDays(now, -HISTORY))}.`)
    : all.length ? "За цим пошуком нічого не знайдено." : "На цей день записок немає.";
  btn("print").disabled = !day || !all.length;
  btn("now").disabled = day === now;
  btn("prev").disabled = btn("next").disabled = !day;

  // живі й спочилі завжди в різних блоках
  list.replaceChildren(...[false, true].flatMap((dead) => {
    const groups = treby.flatMap((t) => {
      const group = shown.filter((n) => n.treba === t.id && isDead(n) === dead);
      if (!group.length) return [];
      const th = el("th", "", el("span", "", t.title));
      th.colSpan = 4;
      th.scope = "rowgroup";
      const left = group.filter((n) => !isDone(n, day));
      if (day && day <= now && left.length > 1) {
        th.append(button(`Виконано всі ${left.length}`, "all", `Виконано всі: ${t.title}`, () => mark(left, day)));
      }
      return [el("tbody", "", el("tr", "group", th), ...group.map((n) => row(n, day)))];
    });
    if (!groups.length) return [];
    const th = el("th", "", dead ? "За спочилих" : "За живих");
    th.colSpan = 4;
    return [el("tbody", "side", el("tr", "", th)), ...groups];
  }));
}

const go = (day: string) => {
  date.value = day;
  if (db && day && from && addDays(day, -SOROK) < from) load();
  else render();
};
date.addEventListener("change", () => go(date.value));
[search, treba].forEach((f) => f.addEventListener("input", render));
$("prev").addEventListener("click", () => go(addDays(date.value, -1)));
$("next").addEventListener("click", () => go(addDays(date.value, 1)));
$("now").addEventListener("click", () => go(today()));
$("all").addEventListener("click", () => go(""));
// аркуш на день друкуємо повністю, без пошуку й фільтра
$("print").addEventListener("click", () => {
  search.value = treba.value = "";
  render();
  window.print();
});
addEventListener("afterprint", () => {
  list.classList.remove("one");
  render();
});
// відкрите меню «Ще» закривається, коли натиснули деінде
document.addEventListener("click", (e) => {
  list.querySelectorAll<HTMLDetailsElement>("details[open]").forEach((d) => { if (!d.contains(e.target as Node)) d.open = false; });
});

// ---------- вхід ----------

function show(inside: boolean) {
  $("login").hidden = inside;
  $("cabinet").hidden = !inside;
  $("out").hidden = !db;
}

date.value = today();
if (window.top !== window.self) {
  // кабінет не можна вбудувати в чужу сторінку
  document.body.replaceChildren();
} else if (!db) {
  show(true);
  render();
} else {
  let user = "";
  // запити до бази не можна робити просто в цьому обробнику, тому setTimeout
  db.auth.onAuthStateChange((_event, session) => setTimeout(() => {
    const staff = session?.user.app_metadata.role === "staff";
    if (session && !staff) {
      $("loginErr").textContent = "Цей акаунт не має доступу до кабінету.";
      db.auth.signOut();
    }
    show(staff);
    if (!staff) {
      user = "";
      notes = [];
      list.replaceChildren();
    } else if (user !== session!.user.id) {
      user = session!.user.id;
      load();
    }
  }));
  $("login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const enter = btn("enter");
    if (enter.disabled) return;
    enter.disabled = true;
    $("loginErr").textContent = "";
    const { error } = await db.auth.signInWithPassword({ email: $("email").value.trim(), password: $("password").value });
    enter.disabled = false;
    $("password").value = "";
    // не підказуємо, що саме неправильне
    if (error) $("loginErr").textContent = error.status === 429 ? "Забагато спроб. Зачекайте кілька хвилин."
      : error.status === 400 ? "Неправильна пошта або пароль." : "Не вдалося увійти. Перевірте інтернет.";
  });
  $("out").addEventListener("click", () => db.auth.signOut());

  // нові записки з'являються самі, але не під руками
  const refresh = () => {
    if (user && !document.hidden && !busy && !list.querySelector("details[open]") && !list.classList.contains("one")) load();
  };
  setInterval(refresh, 60_000);
  document.addEventListener("visibilitychange", refresh);
}
