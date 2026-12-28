import { today, validate, yearAfter, type Field, type Result } from "../../supabase/functions/_shared/note.ts";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;

const form = $<HTMLFormElement>("note");
const names = $<HTMLTextAreaElement>("names");
const date = $("date");
const agree = $("agree");
const err = $("err");

const which = $<HTMLDetailsElement>("which");
const opener = which.querySelector("summary")!;
const treba = () => form.querySelector<HTMLInputElement>("[name=treba]:checked")!;
const choose = (id: string) => { form.querySelector<HTMLInputElement>(`[name=treba][value="${id}"]`)!.checked = true; };
const kind = () => form.querySelector<HTMLInputElement>("[name=kind]:checked")?.value;
const parse = () => names.value.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);

const plural = new Intl.PluralRules("uk");
const word = (n: number) => ({ one: "ім’я", few: "імені" } as Record<string, string>)[plural.select(n)] ?? "імен";

function refresh() {
  const t = treba().dataset;
  $("treba").textContent = t.title!;
  $("about").textContent = t.about!;
  $("kindBox").hidden = !("kind" in t);
  $("dateBox").hidden = !("date" in t);
  const dead = "dead" in t || ("kind" in t && kind() === "u");
  // бланк за упокій чорний, за здоров’я червоний, як друковані записки в храмі
  $("paper").classList.toggle("dead", dead);
  $("namesHint").textContent = `Кожне ім’я з нового рядка, у родовому відмінку (за кого?): ${dead ? "Петра, Ганни" : "Івана, Марії"}.`;
  const n = parse().length;
  $("count").textContent = n ? `У записці ${n} ${word(n)}` : "";
}

/** Кнопки з сумами + поле «інша сума» */
const marks: (() => void)[] = [];
document.querySelectorAll<HTMLElement>("[data-sums]").forEach((box) => {
  const input = $(box.dataset.sums!);
  const buttons = [...box.querySelectorAll("button")];
  const mark = () => buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.value === input.value)));
  buttons.forEach((b) => b.addEventListener("click", () => {
    input.value = input.value === b.value ? "" : b.value;
    mark();
  }));
  input.addEventListener("input", () => {
    input.value = input.value.replace(/\D/g, "").slice(0, 6);
    mark();
  });
  marks.push(mark);
});

function show(done: boolean) {
  $("fields").hidden = done;
  $("done").hidden = !done;
}

const clearErr = () => {
  err.textContent = "";
  form.querySelectorAll("[aria-invalid]").forEach((x) => x.removeAttribute("aria-invalid"));
};

const api = import.meta.env.PUBLIC_SUPABASE_URL;
// той самий номер у повторних спробах: записка не запишеться двічі
let id = crypto.randomUUID();
const body = () => ({
  id, treba: treba().value, kind: kind() ?? null, names: parse(), date: date.value || null,
  amount: Number($("sum").value), agree: agree.checked, website: $("website").value,
});
const fieldOf: Record<Field, () => HTMLElement> = {
  treba: () => opener, names: () => names, date: () => date, sum: () => $("sum"), agree: () => agree,
  kind: () => form.querySelector<HTMLElement>("[name=kind]")!,
};
function fail(r: Extract<Result, { error: string }>) {
  err.textContent = r.error;
  const f = fieldOf[r.field]();
  f.setAttribute("aria-invalid", "true");
  f.focus();
}

/** Порожній рядок, якщо записку прийнято */
async function send(): Promise<string | Extract<Result, { error: string }>> {
  try {
    const r = await fetch(`${api}/functions/v1/submit-note`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body()), signal: AbortSignal.timeout(20000),
    });
    if (r.ok) return "";
    if (r.status === 422) return await r.json();
    if (r.status === 429) return "Забагато записок за короткий час. Зачекайте 10 хвилин і спробуйте ще раз.";
  } catch { /* немає зв'язку */ }
  return "Не вдалося надіслати. Перевірте інтернет і натисніть ще раз: імена збережено на екрані.";
}

form.addEventListener("change", () => {
  refresh();
  clearErr();
});
names.addEventListener("input", () => { refresh(); clearErr(); });

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const submit = $<HTMLButtonElement>("submit");
  if (submit.disabled) return;
  clearErr();
  const bad = validate(body());
  if ("error" in bad) return fail(bad);

  if (api) {
    submit.disabled = true;
    submit.textContent = "Надсилаємо…";
    const problem = await send();
    submit.disabled = false;
    submit.textContent = "Надіслати записку";
    if (typeof problem === "object") return fail(problem);
    if (problem) {
      err.textContent = problem;
      return;
    }
    id = crypto.randomUUID();
  }
  $("doneNames").replaceChildren(...parse().map((n) => Object.assign(document.createElement("li"), { textContent: n })));
  const sum = Number($("sum").value);
  $("doneSum").textContent = sum ? `Пожертва: ${sum} грн. ${api ? "Оплату на сайті ще не підключено." : "На готовому сайті тут відкриється оплата."}` : "Без пожертви.";
  show(true);
  $("done").focus({ preventScroll: true });
  $("paper").scrollIntoView();
});

$("again").addEventListener("click", () => {
  const chosen = treba().value;
  form.reset();
  choose(chosen);
  marks.forEach((m) => m());
  refresh();
  show(false);
  names.focus();
});

// Вибір мишею чи пальцем закриває список; стрілки на клавіатурі лише перебирають (detail = 0)
which.addEventListener("click", (e) => {
  if (e.detail && (e.target as Element).closest(".list label")) which.open = false;
});
which.addEventListener("keydown", (e) => {
  if (!which.open || (e.key !== "Escape" && !(e.key === "Enter" && e.target !== opener))) return;
  e.preventDefault();
  which.open = false;
  opener.focus();
});
document.addEventListener("click", (e) => { if (!which.contains(e.target as Node)) which.open = false; });

// Рядок зі списку треб або день поминання одразу відкриває потрібну записку
document.addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLElement>("[data-pick]");
  if (!b) return;
  choose(b.dataset.pick!);
  if (b.dataset.day) date.value = b.dataset.day;
  show(false);
  refresh();
  clearErr();
  $("paper").scrollIntoView();
  names.focus({ preventScroll: true });
});

$("give").addEventListener("click", () => {
  const v = Number($("gift").value);
  $("giveMsg").textContent = v ? `На готовому сайті тут відкриється оплата ${v} грн.` : "Вкажіть суму пожертви.";
});

date.min = today();
date.max = yearAfter(today());
marks.forEach((m) => m());
refresh();
