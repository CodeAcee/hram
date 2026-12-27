import { treby } from "../data/treby";
import { SOROK, dayNumber, isDead, today, type Note } from "../data/notes";
import { doneExamples, examples as notes } from "../data/examples";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const date = $("day");
const search = $("search");
const treba = $<HTMLSelectElement>("treba");
const list = $<HTMLTableElement>("list");

// макет: позначки живуть до перезавантаження сторінки
const key = (id: number, day: string) => `${id}|${day}`;
const done = new Set(doneExamples.map(([id, day]) => key(id, day)));

const pay = { none: "Без пожертви", pending: "Очікує оплати", paid: "Оплачена" };
const human = (day: string) => new Date(`${day}T00:00`).toLocaleDateString("uk", { day: "numeric", month: "long", year: "numeric" });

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
  const isDone = done.has(key(n.id, day));
  const count = [...done].filter((k) => k.startsWith(`${n.id}|`)).length;
  const names = el("td", "names", who);
  if (n.treba === "s") names.append(el("small", "", day ? `день ${dayNumber(n, day)} із ${SOROK}` : `виконано ${count} із ${SOROK}`));
  if (!day) names.append(el("small", "", `${n.treba === "s" ? "з " : ""}${human(n.service_date)}`));

  const finished = day ? isDone : count >= (n.treba === "s" ? SOROK : 1);
  const acts = el("td", "acts");
  if (day) {
    acts.append(button(isDone ? "Скасувати" : "Виконано", isDone ? "btn alt" : "btn", `${isDone ? "Скасувати виконання" : "Виконано"}: ${who}`, () => {
      if (!done.delete(key(n.id, day))) done.add(key(n.id, day));
      render();
      list.querySelector<HTMLElement>(`[data-id="${n.id}"] .btn`)?.focus();
    }));
  }
  if (!n.accepted && !finished) {
    acts.append(button("Прийняти", "small", `Прийняти до виконання: ${who}`, () => {
      n.accepted = true;
      render();
      list.querySelector<HTMLElement>(`[data-id="${n.id}"] button`)?.focus();
    }));
  }
  const tr = el("tr", isDone ? "is-done" : "");
  acts.append(button("Друк", "small", `Друкувати записку: ${who}`, () => {
    tr.classList.add("only");
    tr.parentElement!.classList.add("has-only");
    list.classList.add("one");
    window.print();
  }));
  tr.dataset.id = String(n.id);
  tr.append(
    names,
    el("td", "sum", n.amount ? `${n.amount} грн` : "", el("small", n.payment_status, pay[n.payment_status])),
    el("td", "state", finished ? "Виконана" : n.accepted ? "Прийнята до виконання" : "Нова"),
    acts,
  );
  return tr;
}

function render() {
  const day = date.value;
  const q = search.value.trim().toLocaleLowerCase("uk");
  const shown = notes.filter((n) =>
    (!day || dayNumber(n, day)) &&
    (!treba.value || n.treba === treba.value) &&
    (!q || n.names.some((x) => x.toLocaleLowerCase("uk").includes(q))));

  $("head").textContent = day ? `Записки на ${human(day)}` : "Усі записки";
  $("left").textContent = !shown.length ? "Записок не знайдено"
    : day ? `Виконано ${shown.filter((n) => done.has(key(n.id, day))).length} із ${shown.length}` : `Записок: ${shown.length}`;
  $<HTMLButtonElement>("print").disabled = !day;

  // живі й спочилі завжди в різних блоках
  list.replaceChildren(...[false, true].flatMap((dead) => {
    const groups = treby.flatMap((t) => {
      const rows = shown.filter((n) => n.treba === t.id && isDead(n) === dead).map((n) => row(n, day));
      if (!rows.length) return [];
      const th = el("th", "", t.title);
      th.colSpan = 4;
      th.scope = "rowgroup";
      return [el("tbody", "", el("tr", "group", th), ...rows)];
    });
    if (!groups.length) return [];
    const th = el("th", "", dead ? "За спочилих" : "За живих");
    th.colSpan = 4;
    return [el("tbody", "side", el("tr", "", th)), ...groups];
  }));
}

[date, search, treba].forEach((f) => f.addEventListener("input", render));
$("now").addEventListener("click", () => { date.value = today(); render(); });
$("all").addEventListener("click", () => { date.value = ""; render(); });
// аркуш на день друкуємо повністю, без пошуку й фільтра
$("print").addEventListener("click", () => {
  search.value = treba.value = "";
  render();
  window.print();
});
addEventListener("afterprint", render);
addEventListener("afterprint", () => list.classList.remove("one"));

date.value = today();
render();
