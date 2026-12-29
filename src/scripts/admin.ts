import { createClient } from "@supabase/supabase-js";
import { treby } from "../data/treby";
import { SOROK, addDays, dayNumber, isDead, isDone, isDue, today, type Note } from "../data/notes";
import { examples } from "../data/examples";
import { photoUrl, posted, type Post } from "../data/life";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const cabinet = $("cabinet");
const search = $("search");
const list = $("list");
const sheet = $<HTMLDialogElement>("sheet");
const cal = $("cal");
const toast = $("toast");
const treba = () => document.querySelector<HTMLInputElement>("[name=treba]:checked")!.value;

const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_KEY: key } = import.meta.env;
/** Без ключів кабінет показує вигадані приклади */
const db = url && key ? createClient(url, key) : null;

type View = "day" | "new" | "pay" | "all" | "life";
const HISTORY = 90;
let notes: Note[] = db ? [] : examples;
let from = "";
let busy = false;
let view: View = "day";
let day = today();
/** перше число місяця, який показує календар */
let month = `${day.slice(0, 7)}-01`;
/** записка, відкрита в панелі */
let opened = "";

const pay = { none: "без пожертви", pending: "очікує оплати", paid: "оплачена" };
const title = (n: Note) => treby.find((t) => t.id === n.treba)!.title;
const who = (n: Note) => n.names.join(", ");
const format = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00`).toLocaleDateString("uk", o);
const human = (d: string) => format(d, { day: "numeric", month: "long", ...(d.slice(0, 4) !== today().slice(0, 4) && { year: "numeric" }) });
const plural = new Intl.PluralRules("uk");
const count = (n: number) => `${n} ${({ one: "записка", few: "записки" } as Record<string, string>)[plural.select(n)] ?? "записок"}`;
const isNew = (n: Note) => !n.accepted && !n.done.length;
const finished = (n: Note) => n.done.length >= (n.treba === "s" ? SOROK : 1);

// ---------- дані ----------

async function load() {
  if (!db) return render();
  const start = addDays(day < today() ? day : today(), -HISTORY);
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
async function save(query: () => PromiseLike<{ error: unknown; data?: unknown[] | null }>, apply: () => void) {
  if (busy) return false;
  busy = true;
  list.setAttribute("aria-busy", "true");
  const { error, data } = db ? await query() : { error: null, data: undefined };
  busy = false;
  list.removeAttribute("aria-busy");
  // порожня відповідь означає, що запис уже видалили або немає прав
  if (error || (data && !data.length)) {
    say("Не вдалося зберегти. Спробуйте ще раз.", true);
    load();
    return false;
  }
  say("");
  apply();
  render();
  return true;
}
const ids = (some: Note[]) => some.map((n) => n.id);

async function mark(some: Note[], on: string) {
  const ok = await save(
    () => db!.from("note_days").upsert(some.map((n) => ({ note_id: n.id, day: on })), { ignoreDuplicates: true }),
    () => some.forEach((n) => n.done.push(on)));
  if (!ok) return;
  some.forEach((n) => list.querySelector(`[data-id="${n.id}"]`)?.classList.add("fresh"));
  say(some.length > 1 ? `Виконано: ${count(some.length)}` : "Виконано", false, () => unmark(some, on));
}
/** Усі записки в some однієї треби */
const unmark = (some: Note[], on: string) => {
  const soro = some[0].treba === "s";
  return save(() => {
    const q = db!.from("note_days").delete().in("note_id", ids(some));
    return soro ? q.eq("day", on) : q;
  }, () => some.forEach((n) => { n.done = soro ? n.done.filter((d) => d !== on) : []; }));
};
const change = async (some: Note[], patch: Partial<Pick<Note, "accepted" | "payment_status">>, text: string) => {
  if (await save(() => db!.from("notes").update(patch).in("id", ids(some)).select("id"), () => some.forEach((n) => Object.assign(n, patch)))) say(text);
};
const remove = async (n: Note) => {
  if (await save(() => db!.from("notes").delete().eq("id", n.id).select("id"), () => { notes = notes.filter((x) => x !== n); })) say("Записку видалено");
};

// ---------- вигляд ----------

let timer = 0;
function say(text: string, keep = false, undo?: () => void) {
  clearTimeout(timer);
  toast.replaceChildren(...(text ? [el("span", "", text)] : []), ...(undo ? [button("Скасувати", "", undo)] : []));
  // панель діалогу лежить над усім, тому повідомлення показуємо в ній
  (sheet.open ? sheet : cabinet).append(toast);
  if (text && !keep) timer = window.setTimeout(() => say(""), 7000);
}

// усе через textContent: імена вводять сторонні люди
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", ...kids: (Node | string)[]) {
  const e = document.createElement(tag);
  e.className = cls;
  e.append(...kids);
  return e;
}
function button(text: string, cls: string, click: () => void, label = "") {
  const b = el("button", cls, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", click);
  return b;
}

/** Після перемальовування фокус лишається на тій самій записці */
const focus = (id: string, what: string) => list.querySelector<HTMLElement>(`[data-id="${id}"] ${what}`)?.focus();

function row(n: Note) {
  const daily = view === "day";
  const done = daily ? isDone(n, day) : finished(n);
  const li = el("li", `row${done ? " is-done" : ""}${isDead(n) ? " dead" : ""}`);
  li.dataset.id = n.id;
  // наперед не відмічаємо: цей день ще не настав
  if (daily && day <= today()) {
    const tick = button("", "tick", async () => {
      await (done ? unmark([n], day) : mark([n], day));
      focus(n.id, ".tick");
    }, `Виконано: ${who(n)}`);
    tick.setAttribute("aria-pressed", String(done));
    li.append(tick);
  }
  const info = el("small");
  const add = (text: string, cls = "") => info.append(el("i", cls, text));
  if (isNew(n)) add("Нова", "new");
  else if (!daily) add(finished(n) ? "Виконана" : "Прийнята");
  if (!daily) add(title(n));
  if (n.treba === "s") add(daily ? `день ${dayNumber(n, day)} із ${SOROK}` : `виконано ${n.done.length} із ${SOROK}`);
  else if (daily && n.service_date < day && !done) add(`не прочитана з ${human(n.service_date)}`, "late");
  li.append(button("", "open", () => open(n.id)));
  li.lastElementChild!.append(el("b", "", who(n)), info);
  if (n.amount) li.append(el("span", "money", el("b", "", `${n.amount} грн`), el("span", n.payment_status, pay[n.payment_status])));
  if (view === "new") li.append(button("Прийняти", "quick", () => change([n], { accepted: true }, "Прийнято до виконання"), `Прийняти: ${who(n)}`));
  if (view === "pay") li.append(button("Отримано", "quick", () => change([n], { payment_status: "paid" }, "Оплату отримано"), `Оплату отримано: ${who(n)}`));
  return li;
}

/** Живі й спочилі завжди в різних блоках, усередині за требами */
const split = (some: Note[]) => [false, true].map((dead) => ({
  dead,
  title: dead ? "За спочилих" : "За живих",
  groups: treby.map((t) => ({ title: t.title, notes: some.filter((n) => n.treba === t.id && isDead(n) === dead) })).filter((g) => g.notes.length),
})).filter((s) => s.groups.length);

function block(name: string, some: Note[], all?: HTMLElement) {
  return [el("div", "top", el("h3", "", name), ...(all ? [all] : [])), el("ul", "rows", ...some.map(row))];
}

function render() {
  const now = today();
  const q = search.value.trim().toLocaleLowerCase("uk");
  const due = notes.filter((n) => isDue(n, day, now));
  const fresh = notes.filter(isNew);
  const wait = notes.filter((n) => n.payment_status === "pending");
  const shown = { day: due, new: fresh, pay: wait, all: notes.filter((n) =>
    (!treba() || n.treba === treba()) && (!q || n.names.some((x) => x.toLocaleLowerCase("uk").includes(q)))), life: [] }[view];

  cabinet.dataset.view = view;
  const badge = { day: notes.filter((n) => isDue(n, now, now) && !isDone(n, now)).length, new: fresh.length, pay: wait.length, all: 0, life: 0 };
  $("nav").querySelectorAll("button").forEach((b) => {
    const v = b.dataset.view as View;
    b.querySelector("span")!.textContent = badge[v] ? String(badge[v]) : "";
    if (v === view && (v !== "day" || day === now)) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  calendar();
  cal.hidden = view !== "day" && matchMedia("(max-width:900px)").matches;
  $("treba").hidden = view !== "all";
  $("print").hidden = view !== "day" || !due.length;
  list.hidden = view === "life";
  $("life").hidden = view !== "life";
  if (view === "life") {
    $("head").textContent = "Життя храму";
    $("sub").textContent = "Новини, події й оголошення на сайті";
    return;
  }

  if (view === "day") {
    const near = { [now]: "Сьогодні", [addDays(now, 1)]: "Завтра", [addDays(now, -1)]: "Учора" }[day];
    $("head").textContent = near ?? human(day);
    const done = due.filter((n) => isDone(n, day)).length;
    $("sub").textContent = `${format(day, { weekday: "long" })}${near ? `, ${human(day)}` : ""}${due.length ? `. Виконано ${done} з ${due.length}` : ""}`;
    list.replaceChildren(...split(due).flatMap((s) => [
      el("h2", `side${s.dead ? " dead" : ""}`, s.title),
      el("div", "card", ...s.groups.flatMap((g) => {
        const left = g.notes.filter((n) => !isDone(n, day));
        return block(g.title, g.notes, day <= now && left.length > 1 ? button("Виконати всі", "", () => mark(left, day), `Виконати всі: ${g.title}`) : undefined);
      })),
    ]));
  } else {
    $("head").textContent = { new: "Нові записки", pay: "Очікують оплати", all: "Усі записки" }[view];
    $("sub").textContent = !shown.length ? "" : `${count(shown.length)}${view === "all" ? ` з ${human(from || addDays(now, -HISTORY))}` : ""}`;
    const dates = [...new Set(shown.map((n) => n.service_date))].sort();
    if (view === "all") dates.reverse();
    list.replaceChildren(el("div", "card", ...dates.flatMap((d) => block(human(d), shown.filter((n) => n.service_date === d)))));
    if (view === "new" && fresh.length > 1) {
      list.querySelector(".top")!.append(button("Прийняти всі", "", () => change(fresh, { accepted: true }, "Прийнято до виконання")));
    }
  }
  if (!shown.length) {
    list.replaceChildren(el("p", "empty", { day: "На цей день записок немає", new: "Нових записок немає", pay: "Усі пожертви отримано", all: "Нічого не знайдено" }[view]));
  }
  if (sheet.open) details();
}

// ponytail: крапки рахуємо лише за разовими записками, сорокоуст і так іде щодня
function calendar() {
  $("month").textContent = format(month, { month: "long", year: "numeric" }).replace(" р.", "");
  const has = new Set(notes.filter((n) => n.treba !== "s").map((n) => n.service_date));
  const monday = addDays(month, -((new Date(month).getUTCDay() + 6) % 7));
  const weeks = [];
  for (let w = monday; w < month || w.slice(0, 7) === month.slice(0, 7); w = addDays(w, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(w, i));
    weeks.push(el("div", `week${days.includes(day) ? " cur" : ""}`, ...days.map((d) => {
      const b = button(String(+d.slice(8)), `${d.slice(0, 7) !== month.slice(0, 7) ? "far " : ""}${d === today() ? "now " : ""}${has.has(d) ? "has" : ""}`,
        () => { go(d); $("days").querySelector<HTMLElement>("[aria-pressed=true]")?.focus(); }, `${human(d)}${has.has(d) ? ", є записки" : ""}`);
      b.setAttribute("aria-pressed", String(view === "day" && d === day));
      return b;
    })));
  }
  $("days").replaceChildren(...weeks);
}

// ---------- панель записки ----------

function open(id: string) {
  opened = id;
  details();
  if (!sheet.open) sheet.showModal();
}
function details() {
  const n = notes.find((x) => x.id === opened);
  if (!n) return sheet.close();
  const soro = n.treba === "s";
  // поза списком дня разову записку відмічаємо сьогоднішнім числом
  const on = view === "day" ? day : soro || n.service_date > today() ? "" : today();
  const done = on ? isDone(n, on) : finished(n);
  const facts: [string, string][] = [
    [soro ? "Початок" : "Дата", human(n.service_date)],
    ...(soro ? [["Виконано", `${n.done.length} із ${SOROK} днів`] as [string, string]] : []),
    ["Пожертва", n.amount ? `${n.amount} грн, ${pay[n.payment_status]}` : pay.none],
    ["Стан", finished(n) ? "Виконана" : n.accepted ? "Прийнята до виконання" : "Нова"],
  ];
  const acts = el("div", "acts");
  if (on && on <= today()) {
    acts.append(done ? button("Зняти позначку «Виконано»", "btn alt", () => unmark([n], on)) : button("Виконано", "btn", () => mark([n], on)));
  }
  if (isNew(n)) acts.append(button("Прийняти до виконання", "btn alt", () => change([n], { accepted: true }, "Прийнято до виконання")));
  if (n.amount) {
    const paid = n.payment_status === "paid";
    acts.append(button(paid ? "Скасувати оплату" : "Оплату отримано", "btn alt",
      () => change([n], { payment_status: paid ? "pending" : "paid" }, paid ? "Оплату скасовано" : "Оплату отримано")));
  }
  acts.append(button("Друкувати", "btn alt", () => print([n], human(on || n.service_date), on)));
  const del = button("Видалити записку", "plain", () => {
    if (del.dataset.sure) return void remove(n);
    del.dataset.sure = "1";
    del.textContent = "Видалити назавжди?";
  });
  acts.append(del);

  const h2 = el("h2", "", title(n));
  h2.id = "who";
  h2.tabIndex = -1;
  h2.autofocus = true;
  const again = sheet.open;
  sheet.classList.toggle("dead", isDead(n));
  sheet.replaceChildren(
    button("Закрити", "close", () => sheet.close()), h2,
    el("ul", "", ...n.names.map((x) => el("li", "", x))),
    el("dl", "", ...facts.flatMap(([k, v]) => [el("dt", "", k), el("dd", "", v)])),
    acts, ...(again ? [toast] : []));
  if (again) h2.focus();
}
sheet.addEventListener("close", () => {
  cabinet.append(toast);
  focus(opened, ".open");
});
sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });

// ---------- життя храму ----------

const postForm = $<HTMLFormElement>("post");
let posts: Post[] = [];

async function loadPosts() {
  if (db) {
    const { data, error } = await db.from("posts").select("id,title,body,photos,created_at,hidden").order("created_at", { ascending: false }).limit(50);
    if (error) return say("Не вдалося завантажити новини. Перевірте інтернет.", true);
    posts = data;
  }
  $("posts").replaceChildren(...posts.map((p) => {
    const del = button("Видалити", "", async () => {
      if (!del.dataset.sure) {
        del.dataset.sure = "1";
        del.textContent = "Точно видалити?";
        return;
      }
      del.disabled = true;
      if (db) {
        const { data, error } = await db.from("posts").delete().eq("id", p.id).select("id");
        if (error || !data.length) say("Не вдалося видалити. Спробуйте ще раз.", true);
        else {
          if (p.photos.length) await db.storage.from("life").remove(p.photos);
          say("Новину видалено");
        }
      } else posts = posts.filter((x) => x !== p);
      loadPosts();
    }, `Видалити: ${p.title}`);
    const hide = button("", "", async () => {
      const hidden = !p.hidden;
      if (!await save(() => db!.from("posts").update({ hidden }).eq("id", p.id).select("id"), () => { p.hidden = hidden; })) return;
      show();
      say(hidden ? "Приховано, на сайті новини не видно" : "Новина знову на сайті");
    });
    const small = el("small");
    const row = el("article", "post", el("div", "", el("b", "", p.title), small), el("span", "", hide, del));
    const show = () => {
      hide.textContent = p.hidden ? "Показати" : "Приховати";
      hide.setAttribute("aria-label", `${hide.textContent}: ${p.title}`);
      small.textContent = posted(p) + (p.hidden ? ", приховано" : "");
      row.classList.toggle("off", p.hidden);
    };
    show();
    if (p.photos.length) row.prepend(Object.assign(new Image(), { src: photoUrl(p.photos[0]), alt: "" }));
    return row;
  }));
}

/** Зменшуємо фото в браузері: швидше вантажиться, а геомітка й дані камери не потрапляють на сайт */
async function shrink(file: File) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = el("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("photo"))), "image/jpeg", 0.82));
}

$("postPhotos").addEventListener("change", () => {
  const n = $("postPhotos").files!.length;
  $("picked").textContent = n ? `Обрано: ${n}` : "";
});
postForm.addEventListener("reset", () => { $("picked").textContent = ""; });

postForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const publish = $<HTMLButtonElement>("publish");
  const files = [...$("postPhotos").files!];
  const title = $("postTitle").value.trim();
  const body = $<HTMLTextAreaElement>("postBody").value.trim();
  if (publish.disabled) return;
  if (!title) return say("Впишіть заголовок.");
  if (files.length > 10) return say("Можна додати до 10 фото.");
  publish.disabled = true;
  publish.textContent = "Публікуємо…";
  const photos: string[] = [];
  try {
    if (db) {
      for (const f of files) {
        const name = `${crypto.randomUUID()}.jpg`;
        const { error } = await db.storage.from("life").upload(name, await shrink(f), { contentType: "image/jpeg", cacheControl: "31536000" });
        if (error) throw error;
        photos.push(name);
      }
      const { error } = await db.from("posts").insert({ title, body, photos });
      if (error) throw error;
    } else posts = [{ id: crypto.randomUUID(), title, body, photos, created_at: new Date().toISOString(), hidden: false }, ...posts];
    postForm.reset();
    say("Опубліковано");
    await loadPosts();
  } catch {
    // новини немає, тож і завантажені до неї фото прибираємо
    if (db && photos.length) await db.storage.from("life").remove(photos);
    say("Не вдалося опублікувати. Перевірте інтернет і фото, текст збережено на екрані.", true);
  }
  publish.disabled = false;
  publish.textContent = "Опублікувати";
});

// ---------- друк ----------

const paper = $("paper");
/** Аркуш складаємо окремо від екрана: чорним по білому, живі й спочилі в різних блоках */
function fill(some: Note[], heading: string, on: string) {
  paper.replaceChildren(el("h1", "", heading), ...split(some).flatMap((s) => [
    el("h2", "", s.title),
    ...s.groups.flatMap((g) => [el("h3", "", g.title), ...g.notes.map((n) => {
      const p = el("p", "", who(n));
      if (n.treba === "s" && on) p.append(el("small", "", `день ${dayNumber(n, on)} із ${SOROK}`));
      else if (on && n.service_date < on && !n.done.length) p.append(el("small", "", `не прочитана з ${human(n.service_date)}`));
      return p;
    })]),
  ]));
}
function print(some: Note[], heading: string, on: string) {
  fill(some, heading, on);
  window.print();
}
const printDay = () => fill(notes.filter((n) => isDue(n, day, today())), `Записки, ${human(day)}`, day);
$("print").addEventListener("click", () => { printDay(); window.print(); });
// друк із меню браузера
addEventListener("beforeprint", () => { if (!paper.childElementCount && !cabinet.hidden) printDay(); });
addEventListener("afterprint", () => paper.replaceChildren());

// ---------- переходи ----------

function go(to: string) {
  day = to;
  month = `${to.slice(0, 7)}-01`;
  view = "day";
  if (db && from && addDays(to, -SOROK) < from) load();
  else render();
}
$("nav").addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLElement>("[data-view]");
  if (!b) return;
  search.value = "";
  scrollTo(0, 0);
  if (b.dataset.view === "day") return go(today());
  view = b.dataset.view as View;
  render();
  if (view === "life") loadPosts();
});
search.addEventListener("input", () => { view = "all"; render(); });
$("treba").addEventListener("input", render);
const flip = (n: 1 | -1) => {
  // на телефоні видно один тиждень, тож гортаємо тижнями
  if (matchMedia("(max-width:900px)").matches && !cal.classList.contains("whole")) return go(addDays(day, 7 * n));
  month = `${addDays(month, n > 0 ? 32 : -1).slice(0, 7)}-01`;
  calendar();
};
$("prev").addEventListener("click", () => flip(-1));
$("next").addEventListener("click", () => flip(1));
$("month").addEventListener("click", () => {
  const whole = cal.classList.toggle("whole");
  $("month").setAttribute("aria-expanded", String(whole));
  // згорнутий календар завжди показує тиждень вибраного дня
  month = `${day.slice(0, 7)}-01`;
  calendar();
});
matchMedia("(max-width:900px)").addEventListener("change", render);

// ---------- вхід ----------

function show(inside: boolean) {
  $("login").hidden = inside;
  cabinet.hidden = !inside;
  $("out").hidden = !db;
}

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
      search.value = "";
      postForm.reset();
      if (sheet.open) sheet.close();
      go(today());
    } else if (user !== session!.user.id) {
      user = session!.user.id;
      load();
    }
  }));
  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const enter = $<HTMLButtonElement>("enter");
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
    if (user && !document.hidden && !busy && !sheet.open && !paper.childElementCount) load();
  };
  setInterval(refresh, 60_000);
  document.addEventListener("visibilitychange", refresh);
}
