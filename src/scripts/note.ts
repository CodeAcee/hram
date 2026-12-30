import { jar } from "../data/contacts";
import { titles, today, validate, yearAfter, type Field, type Result } from "../../supabase/functions/_shared/note.ts";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;

const form = $<HTMLFormElement>("note");
const names = $<HTMLTextAreaElement>("names");
const date = $("date");
const agree = $("agree");
const err = $("err");

const treba = () => form.querySelector<HTMLInputElement>("[name=treba]:checked")!;
const choose = (id: string) => { form.querySelector<HTMLInputElement>(`[name=treba][value="${id}"]`)!.checked = true; };
const kind = () => form.querySelector<HTMLInputElement>("[name=kind]:checked")?.value;
const parse = () => names.value.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);

const plural = new Intl.PluralRules("uk");
const word = (n: number) => ({ one: "ім’я", few: "імені" } as Record<string, string>)[plural.select(n)] ?? "імен";

/** День поминання з розділу «Дев’ятий і сороковий день», підпис під датою */
const memory = { day: "", title: "" };

function refresh() {
  const t = treba().dataset;
  $("treba").textContent = t.title!;
  $("kindBox").hidden = !("kind" in t);
  $("dateBox").hidden = !("date" in t);
  const dead = "dead" in t || ("kind" in t && kind() === "u");
  // бланк за упокій чорний, о здравії червоний, як друковані записки в храмі
  $("paper").classList.toggle("dead", dead);
  $("namesHint").textContent = `Кожне ім’я з нового рядка, у родовому відмінку (за кого?): ${dead ? "Петра, Ганни" : "Івана, Марії"}.`;
  // дату змінили або обрали іншу требу: підпис уже не про неї
  $("dateHint").textContent = memory.day && date.value === memory.day && treba().value === "p" ? memory.title : "";
  const n = parse().length;
  $("count").textContent = n ? `У записці ${n} ${word(n)}` : "";
}

/** Банка з уже вписаною сумою */
const jarFor = (sum: number) => sum ? `${jar}?a=${sum}` : jar;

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
  treba: () => treba(), names: () => names, date: () => date, sum: () => $("sum"), agree: () => agree,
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
  $("doneSum").textContent = sum ? `Пожертва: ${sum} грн` : "Без пожертви.";
  const pay = $<HTMLAnchorElement>("pay");
  pay.hidden = !sum;
  pay.href = jarFor(sum);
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

// День поминання одразу відкриває потрібну записку
document.addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLElement>("[data-pick]");
  if (!b) return;
  choose(b.dataset.pick!);
  if (b.dataset.day) {
    date.value = memory.day = b.dataset.day;
    memory.title = b.closest(".day")!.querySelector("h3")!.textContent!;
  }
  show(false);
  refresh();
  clearErr();
  $("paper").scrollIntoView();
  names.focus({ preventScroll: true });
});

$<HTMLAnchorElement>("give").addEventListener("click", (e) => {
  (e.currentTarget as HTMLAnchorElement).href = jarFor(Number($("gift").value));
});

// посилання з інших сторінок одразу відкриває потрібну требу
const want = new URLSearchParams(location.search).get("treba") ?? "";
if (Object.hasOwn(titles, want)) choose(want);
date.min = today();
date.max = yearAfter(today());
marks.forEach((m) => m());
refresh();
