import { createClient } from "@supabase/supabase-js";
import { treby } from "../data/treby";
import { SOROK, addDays, dayNumber, isDead, isDone, isDue, today, type Note } from "../data/notes";
import { examples } from "../data/examples";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const date = $("day");
const search = $("search");
const treba = () => document.querySelector<HTMLInputElement>("[name=treba]:checked")!.value;
const list = $("list");
const btn = (id: string) => $<HTMLButtonElement>(id);

const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_KEY: key } = import.meta.env;
/** Без ключів кабінет показує вигадані приклади */
const db = url && key ? createClient(url, key) : null;

const HISTORY = 90;
let notes: Note[] = db ? [] : examples;
let from = "";
let busy = false;

const pay = { none: "без пожертви", pending: "очікує оплати", paid: "оплачена" };
const plural = new Intl.PluralRules("uk");
const word = (n: number) => ({ one: "записка", few: "записки" } as Record<string, string>)[plural.select(n)] ?? "записок";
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
  const note = focus && list.querySelector(`[data-id="${focus}"]`);
  if (!note) return;
  note.classList.add("fresh");
  note.querySelector<HTMLElement>(".tick, summary")?.focus();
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

  const names = el("p", "names", `${who}\u2002`);
  if (soro) names.append(el("small", "", day ? `день ${dayNumber(n, day)} із ${SOROK}` : `виконано ${n.done.length} із ${SOROK}`));
  if (!day) names.append(el("small", "", `${soro ? "з " : ""}${human(n.service_date)}`));
  else if (!soro && n.service_date < day) names.append(el("small", "late", `не прочитана з ${human(n.service_date, false)}`));

  const note = el("div", `note${done && day ? " done" : ""}`, names);
  note.dataset.id = n.id;
  // наперед не відмічаємо: цей день ще не настав
  if (day && day <= today()) {
    const tick = button("Виконано", "tick", `Виконано: ${who}`, () => (done ? unmark(n, day) : mark([n], day, n.id)));
    tick.setAttribute("aria-pressed", String(done));
    note.append(tick);
  }

  const menu = el("div", "menu");
  if (!n.accepted && !finished) menu.append(button("Прийняти до виконання", "link", `Прийняти до виконання: ${who}`, () => change(n, { accepted: true })));
  if (n.amount) {
    const paid = n.payment_status === "paid";
    const text = paid ? "Скасувати оплату" : "Оплату отримано";
    menu.append(button(text, "link", `${text}: ${who}`, () => change(n, { payment_status: paid ? "pending" : "paid" })));
  }
  menu.append(
    button("Друкувати", "link", `Друкувати записку: ${who}`, () => {
      note.classList.add("only");
      list.classList.add("one");
      window.print();
    }),
    button("Видалити", "link", `Видалити записку: ${who}`, () => {
      if (confirm(`Видалити записку «${who}» назавжди?`)) remove(n);
    }),
  );
  const state = finished ? "Виконана" : n.accepted ? "Прийнята" : el("b", "", "Нова");
  const sum = `${n.amount ? `${n.amount} грн, ` : ""}${pay[n.payment_status]}`;
  note.append(el("details", "", el("summary", "", el("span", "", state), el("span", n.payment_status, sum), el("u", "", "ще")), menu));
  return note;
}

function render() {
  const day = date.value;
  const now = today();
  const q = day ? "" : search.value.trim().toLocaleLowerCase("uk");
  const all = notes.filter((n) => !day || isDue(n, day, now));
  const shown = day ? all : all.filter((n) =>
    (!treba() || n.treba === treba()) &&
    (!q || n.names.some((x) => x.toLocaleLowerCase("uk").includes(q)))).sort((a, b) => b.service_date.localeCompare(a.service_date));

  $("head").textContent = !day ? "Усі записки" : day === now ? `Сьогодні, ${human(day, false)}` : human(day);
  const count = all.filter((n) => isDone(n, day)).length;
  const fresh = all.filter((n) => !n.accepted && !n.done.length).length;
  const wait = all.filter((n) => n.payment_status === "pending").length;
  $("left").textContent = !day ? (shown.length ? `${shown.length} ${word(shown.length)} з ${human(from || addDays(now, -HISTORY))}` : "Нічого не знайдено.")
    : !all.length ? "На цей день записок немає."
    : `${all.length} ${word(all.length)}, ${count === all.length ? "усе виконано" : `виконано ${count}`}.${fresh ? ` Нових: ${fresh}.` : ""}${wait ? ` Очікують оплати: ${wait}.` : ""}`;
  $("flip").hidden = !day;
  $("all").hidden = !day;
  $("find").hidden = !!day;
  $("print").hidden = !day || !all.length;
  $("now").hidden = day === now;
  if (day) {
    $("prev").textContent = `‹ ${human(addDays(day, -1), false)}`;
    $("next").textContent = `${human(addDays(day, 1), false)} ›`;
  }

  // живі й спочилі завжди на різних сторінках
  for (const dead of [false, true]) {
    const groups = treby.flatMap((t) => {
      const group = shown.filter((n) => n.treba === t.id && isDead(n) === dead);
      if (!group.length) return [];
      const top = el("div", "top", el("h3", "", t.title));
      const left = group.filter((n) => !isDone(n, day));
      if (day && day <= now && left.length > 1) {
        top.append(button(`Виконано всі ${left.length}`, "link", `Виконано всі: ${t.title}`, () => mark(left, day)));
      }
      return [el("div", "group", top, ...group.map((n) => row(n, day)))];
    });
    $(dead ? "dead" : "alive").replaceChildren(...(groups.length ? groups : [el("p", "empty", "Записок немає")]));
  }
}

const go = (day: string) => {
  date.value = day;
  if (db && day && from && addDays(day, -SOROK) < from) load();
  else render();
};
date.addEventListener("change", () => go(date.value));
[search, $("treba")].forEach((f) => f.addEventListener("input", render));
$("prev").addEventListener("click", () => go(addDays(date.value, -1)));
$("next").addEventListener("click", () => go(addDays(date.value, 1)));
$("now").addEventListener("click", () => go(today()));
$("all").addEventListener("click", () => go(""));
$("print").addEventListener("click", () => window.print());
addEventListener("afterprint", () => {
  list.classList.remove("one");
  render();
});
// відкрите меню «ще» закривається, коли натиснули деінде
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
      render();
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
