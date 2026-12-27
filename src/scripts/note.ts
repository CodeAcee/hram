import { today } from "../data/notes";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;

const form = $<HTMLFormElement>("note");
const names = $<HTMLTextAreaElement>("names");
const date = $("date");
const agree = $("agree");
const err = $("err");

const treba = () => form.querySelector<HTMLInputElement>("[name=treba]:checked")!;
const kind = () => form.querySelector<HTMLInputElement>("[name=kind]:checked")?.value;
const parse = () => names.value.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);

const plural = new Intl.PluralRules("uk");
const word = (n: number) => ({ one: "ім’я", few: "імені" } as Record<string, string>)[plural.select(n)] ?? "імен";

function refresh() {
  const t = treba().dataset;
  $("title").textContent = t.title!;
  $("more").textContent = t.more!;
  $("kindBox").hidden = !("kind" in t);
  $("dateBox").hidden = !("date" in t);
  const dead = "dead" in t || ("kind" in t && kind() === "u");
  $("namesHint").textContent = `Кожне ім’я з нового рядка, у родовому відмінку (за кого?): ${dead ? "Петра, Ганни" : "Івана, Марії"}.`;
  const n = parse().length;
  $("count").textContent = n ? `У записці ${n} ${word(n)}` : "";
  light(n);
}

/** Одна свічка на кожне ім'я; наявні не чіпаємо, щоб горіли далі */
const candles = $("candles");
function light(n: number) {
  const want = Math.min(n, 12);
  while (candles.childElementCount > want) candles.lastElementChild!.remove();
  while (candles.childElementCount < want) candles.append(document.createElement("i"));
  $("tray").dataset.lit = String(want);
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

function check(): [string, HTMLElement] | null {
  const t = treba().dataset;
  if ("kind" in t && !kind()) return ["Оберіть: за здоров’я чи за упокій.", form.querySelector<HTMLElement>("[name=kind]")!];
  if (!parse().length) return ["Впишіть хоча б одне ім’я.", names];
  if ("date" in t && date.value && date.value < today()) return ["Ця дата вже минула. Оберіть іншу.", date];
  if (!agree.checked) return ["Поставте позначку про згоду.", agree];
  return null;
}

form.addEventListener("change", (e) => {
  refresh();
  clearErr();
  if ((e.target as HTMLInputElement).name !== "treba") return;
  show(false);
  if (innerWidth < 761) $("paper").scrollIntoView();
});
names.addEventListener("input", () => { refresh(); clearErr(); });

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const bad = check();
  err.textContent = bad?.[0] ?? "";
  if (bad) {
    bad[1].setAttribute("aria-invalid", "true");
    return bad[1].focus();
  }

  // TODO: надсилання записки й створення платежу monobank
  $("doneNames").replaceChildren(...parse().map((n) => Object.assign(document.createElement("li"), { textContent: n })));
  const sum = Number($("sum").value);
  $("doneSum").textContent = sum ? `Пожертва: ${sum} грн. На готовому сайті тут відкриється оплата.` : "Без пожертви.";
  show(true);
  $("done").focus({ preventScroll: true });
  $("paper").scrollIntoView();
});

$("again").addEventListener("click", () => {
  const id = treba().value;
  form.reset();
  form.querySelector<HTMLInputElement>(`[name=treba][value=${id}]`)!.checked = true;
  marks.forEach((m) => m());
  refresh();
  show(false);
  names.focus();
});

// «Подати» з підказок і днів поминання: одразу відкриває потрібну записку
document.addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLElement>("[data-pick]");
  if (!b) return;
  const pick = (name: string, value?: string) => {
    const r = value && form.querySelector<HTMLInputElement>(`[name=${name}][value=${value}]`);
    if (r) r.checked = true;
  };
  pick("treba", b.dataset.pick);
  pick("kind", b.dataset.for);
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
marks.forEach((m) => m());
refresh();
