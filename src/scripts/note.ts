const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;

const form = $<HTMLFormElement>("note");
const names = $<HTMLTextAreaElement>("names");
const date = $("date");
const agree = $("agree");
const err = $("err");

const treba = () => form.querySelector<HTMLInputElement>("[name=treba]:checked")!;
const kind = () => form.querySelector<HTMLInputElement>("[name=kind]:checked")?.value;
const parse = () => names.value.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);

const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
};

const plural = new Intl.PluralRules("uk");
const word = (n: number) => ({ one: "ім’я", few: "імені" } as Record<string, string>)[plural.select(n)] ?? "імен";

function refresh() {
  const t = treba().dataset;
  $("title").textContent = t.title!;
  $("kindBox").hidden = !("kind" in t);
  $("dateBox").hidden = !("date" in t);
  const dead = "dead" in t || ("kind" in t && kind() === "u");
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
  err.textContent = "";
  if ((e.target as HTMLInputElement).name !== "treba") return;
  show(false);
  if (innerWidth < 761) $("paper").scrollIntoView();
});
names.addEventListener("input", refresh);

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const bad = check();
  err.textContent = bad?.[0] ?? "";
  if (bad) return bad[1].focus();

  // TODO: надсилання записки й створення платежу monobank
  $("doneNames").replaceChildren(...parse().map((n) => Object.assign(document.createElement("li"), { textContent: n })));
  const sum = Number($("sum").value);
  $("doneSum").textContent = sum ? `Пожертва: ${sum} грн. На готовому сайті тут відкриється оплата.` : "Без пожертви.";
  show(true);
  $("done").focus();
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

$("give").addEventListener("click", () => {
  const v = Number($("gift").value);
  $("giveMsg").textContent = v ? `На готовому сайті тут відкриється оплата ${v} грн.` : "Вкажіть суму пожертви.";
});

date.min = today();
marks.forEach((m) => m());
refresh();
