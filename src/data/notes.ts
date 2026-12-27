import { today } from "../../supabase/functions/_shared/note.ts";
import { treby, type TrebaId } from "./treby.ts";

export { today };

export interface Note {
  id: string;
  treba: TrebaId;
  /** лише для сорокоуста: z за живих, u за спочилих */
  kind?: "z" | "u" | null;
  names: string[];
  service_date: string;
  amount: number;
  /** оплата окремо від виконання: записку без пожертви теж читають */
  payment_status: "none" | "pending" | "paid";
  accepted: boolean;
  /** дні, коли записку прочитали; у сорокоуста їх 40 */
  done: string[];
}

/** Скільки днів триває сорокоуст. Має підтвердити храм */
export const SOROK = 40;

export const iso = (d: Date) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

// рахуємо в UTC, щоб переведення годинника не з'їдало день
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);

/** Який це день поминання (від 1); 0, якщо цього дня записку не читають */
export function dayNumber(note: Pick<Note, "treba" | "service_date">, day: string) {
  const n = Math.round((Date.parse(day) - Date.parse(note.service_date)) / 864e5) + 1;
  return n >= 1 && n <= (note.treba === "s" ? SOROK : 1) ? n : 0;
}

/** Чи показувати записку цього дня. Непрочитана разова записка переходить на сьогодні, щоб про неї не забули */
export const isDue = (n: Pick<Note, "treba" | "service_date" | "done">, day: string, now: string) =>
  dayNumber(n, day) > 0 ||
  (n.treba !== "s" && day === now && n.service_date < now && (!n.done.length || n.done.includes(now)));

/** Чи виконано: сорокоуст за конкретний день, решта раз і назавжди */
export const isDone = (n: Pick<Note, "treba" | "done">, day: string) =>
  n.treba === "s" ? n.done.includes(day) : n.done.length > 0;

export const isDead = (note: Pick<Note, "treba" | "kind">) =>
  note.treba === "s" ? note.kind === "u" : !!treby.find((t) => t.id === note.treba)?.dead;

/** Дні поминання. День смерті рахують першим, тому дев'ятий = +8 */
export function memorial(death: string, now: string) {
  const [y, rest] = [Number(now.slice(0, 4)), death.slice(4)];
  const year = Math.max(y + (`${y}${rest}` < now ? 1 : 0), Number(death.slice(0, 4)) + 1);
  // 29 лютого в невисокосний рік стає 1 березня
  return { ninth: addDays(death, 8), fortieth: addDays(death, 39), anniversary: iso(new Date(`${year}${rest}T00:00`)) };
}
