import { treby, type TrebaId } from "./treby.ts";

export interface Note {
  id: number;
  treba: TrebaId;
  /** лише для сорокоуста: z за живих, u за спочилих */
  kind?: "z" | "u";
  names: string[];
  service_date: string;
  amount: number;
  /** оплата окремо від виконання: записку без пожертви теж читають */
  payment_status: "none" | "pending" | "paid";
  accepted: boolean;
}

/** Скільки днів триває сорокоуст. Має підтвердити храм */
export const SOROK = 40;

export const iso = (d: Date) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
export const today = () => iso(new Date());

// рахуємо в UTC, щоб переведення годинника не з'їдало день
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);

/** Який це день поминання (від 1); 0, якщо цього дня записку не читають */
export function dayNumber(note: Pick<Note, "treba" | "service_date">, day: string) {
  const n = Math.round((Date.parse(day) - Date.parse(note.service_date)) / 864e5) + 1;
  return n >= 1 && n <= (note.treba === "s" ? SOROK : 1) ? n : 0;
}

export const isDead = (note: Pick<Note, "treba" | "kind">) =>
  note.treba === "s" ? note.kind === "u" : !!treby.find((t) => t.id === note.treba)?.dead;

/** Дні поминання. День смерті рахують першим, тому дев'ятий = +8 */
export function memorial(death: string, now: string) {
  const [y, rest] = [Number(now.slice(0, 4)), death.slice(4)];
  const year = Math.max(y + (`${y}${rest}` < now ? 1 : 0), Number(death.slice(0, 4)) + 1);
  // 29 лютого в невисокосний рік стає 1 березня
  return { ninth: addDays(death, 8), fortieth: addDays(death, 39), anniversary: iso(new Date(`${year}${rest}T00:00`)) };
}
