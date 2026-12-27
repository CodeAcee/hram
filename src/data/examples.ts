import { addDays, today, type Note } from "./notes.ts";

const day = (n: number) => addDays(today(), n);

/** Вигадані записки для макета. Справжніх імен тут бути не повинно */
export const examples: Note[] = [
  { id: 1, treba: "z", names: ["Івана", "Марії", "Олени"], service_date: day(0), amount: 100, payment_status: "paid", accepted: true },
  { id: 2, treba: "z", names: ["Андрія", "Софії"], service_date: day(0), amount: 0, payment_status: "none", accepted: false },
  { id: 3, treba: "a", names: ["Дмитра", "Наталії", "Юрія"], service_date: day(0), amount: 50, payment_status: "pending", accepted: false },
  { id: 4, treba: "u", names: ["Петра", "Ганни", "Василя"], service_date: day(0), amount: 200, payment_status: "paid", accepted: true },
  { id: 5, treba: "s", kind: "z", names: ["Михайла"], service_date: day(-11), amount: 500, payment_status: "paid", accepted: true },
  { id: 6, treba: "s", kind: "u", names: ["Степана", "Євдокії"], service_date: day(-39), amount: 0, payment_status: "none", accepted: true },
  { id: 7, treba: "m", names: ["Катерини", "Олексія"], service_date: day(0), amount: 200, payment_status: "pending", accepted: false },
  { id: 8, treba: "p", names: ["Григорія"], service_date: day(1), amount: 100, payment_status: "paid", accepted: false },
  { id: 9, treba: "z", names: ["Тетяни", "Богдана"], service_date: day(-1), amount: 50, payment_status: "paid", accepted: true },
];
/** Виконання: записка + день */
export const doneExamples: [number, string][] = [[9, day(-1)], [5, day(-1)], [5, day(-2)], [6, day(-1)]];
