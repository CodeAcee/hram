// Одні правила для форми в браузері й для сервера. Без залежностей: працює в Deno, Node і браузері

export type TrebaId = "z" | "a" | "u" | "s" | "m" | "p";

// Назви надав храм
export const titles: Record<TrebaId, string> = {
  z: "О здравії", a: "О здравії на акафіст", u: "За упокій", s: "Сорокоуст", m: "Молебень", p: "Панахида",
};
const withDate = "mp";

export const MAX_NAMES = 10;
export const MAX_NAME = 60;
export const MAX_SUM = 100_000;

export interface NewNote {
  id: string;
  treba: TrebaId;
  kind: "z" | "u" | null;
  names: string[];
  date: string;
  amount: number;
}
export type Field = "treba" | "kind" | "names" | "date" | "sum" | "agree";
export type Result = { note: NewNote } | { field: Field; error: string };

/** Сьогодні за київським часом, де б не була людина чи сервер */
export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Kyiv" });

/** Найдальша дата, на яку можна подати записку */
export const yearAfter = (day: string) => `${Number(day.slice(0, 4)) + 1}${day.slice(4)}`;
const isDay = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
// літери з апострофом, дефісом і скороченням на кшталт «прот. Івана»; без посилань, тегів і невидимих знаків
const NAME = /^\p{L}\p{M}{0,2}(?:[\p{L}'’ʼ-]\p{M}{0,2}|\.(?= |$)| (?! ))*$/u;
/** Позначки перед ім’ям, порядок і пояснення надав храм */
export const marks: [string, string][] = [
  ["митр.", "митрополита"],
  ["арх.єп.", "архієпископа"],
  ["єп.", "єпископа"],
  ["прот.", "протоієрея"],
  ["іер.", "ієрея"],
  ["диак.", "диякона"],
  ["мл.", "младенця, до 7 років"],
  ["отр.", "отрока чи отроковиці, від 7 до 14 років"],
  ["бол.", "болящого, хворого"],
  ["н.пр.", "новопреставленого, до 40 днів після смерті"],
  ["пр.п.", "приснопам’ятного, у роковини й пам’ятні дні"],
  ["уб.", "убитого"],
];
// крапка всередині «н.пр.» або «бол.Марії» без пробілу не помилка
const MARKS = new RegExp(`^(?:(?:${marks.map(([m]) => m.replaceAll(".", "\\.")).join("|")}) ?)+(?=\\p{L})`, "iu");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function validate(input: unknown, now = today()): Result {
  const b = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  if (typeof b.id !== "string" || !UUID.test(b.id) || typeof b.treba !== "string" || !Object.hasOwn(titles, b.treba)) {
    return { field: "treba", error: "Оберіть требу." };
  }
  const treba = b.treba as TrebaId;
  const kind = treba === "s" ? (b.kind as "z" | "u") : null;
  if (treba === "s" && kind !== "z" && kind !== "u") return { field: "kind", error: "Оберіть: о здравії чи за упокій." };

  if (!Array.isArray(b.names) || !b.names.length) return { field: "names", error: "Впишіть хоча б одне ім’я." };
  if (b.names.length > MAX_NAMES) return { field: "names", error: `В одній записці може бути до ${MAX_NAMES} імен. Решту подайте ще однією.` };
  const names: string[] = [];
  for (const raw of b.names) {
    const name = typeof raw === "string" ? raw.slice(0, 200).normalize("NFC").trim().replace(/\s+/g, " ") : "";
    if (name.length > MAX_NAME) return { field: "names", error: `Ім’я задовге: «${name.slice(0, 20)}…». Пишіть кожне з нового рядка.` };
    if (!NAME.test(name.replace(MARKS, ""))) return { field: "names", error: `Перевірте ім’я «${name.slice(0, 30)}»: тут мають бути лише літери.` };
    names.push(name);
  }

  let date = now;
  if (withDate.includes(treba) && b.date) {
    if (typeof b.date !== "string" || !isDay(b.date)) return { field: "date", error: "Перевірте дату." };
    if (b.date < now) return { field: "date", error: "Ця дата вже минула. Оберіть іншу." };
    if (b.date > yearAfter(now)) return { field: "date", error: "Оберіть дату в межах року." };
    date = b.date;
  }
  const amount = b.amount ?? 0;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 0 || amount > MAX_SUM) {
    return { field: "sum", error: `Сума має бути від 0 до ${MAX_SUM.toLocaleString("uk")} грн.` };
  }
  if (b.agree !== true) return { field: "agree", error: "Поставте позначку про згоду." };
  return { note: { id: b.id, treba, kind, names, date, amount } };
}

/** Повідомлення в Telegram. Імен тут немає навмисно: це чутливі дані */
export function notice(n: NewNote, admin: string) {
  const kind = n.kind ? (n.kind === "z" ? " о здравії" : " за упокій") : "";
  return [
    `Нова записка: ${titles[n.treba]}${kind}`,
    `Імен: ${n.names.length}. Дата: ${n.date.split("-").reverse().join(".")}.`,
    n.amount ? `Пожертва: ${n.amount} грн, очікує оплати.` : "Без пожертви.",
    admin,
  ].join("\n");
}
