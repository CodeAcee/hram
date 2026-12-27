export type TrebaId = "z" | "a" | "u" | "s" | "m" | "p";

export interface Treba {
  id: TrebaId;
  title: string;
  about: string;
  /** показувати поле «Бажана дата» */
  date?: boolean;
  /** питати, за живих чи за спочилих */
  kind?: boolean;
  /** поминання спочилих: інші приклади імен */
  dead?: boolean;
}

// Назви ще має погодити настоятель
export const treby: Treba[] = [
  { id: "z", title: "За здоров’я", about: "Молитва за живих на літургії" },
  { id: "a", title: "За здоров’я на акафіст", about: "Молитва за живих під час акафіста" },
  { id: "u", title: "За упокій", about: "Молитва за спочилих на літургії", dead: true },
  { id: "s", title: "Сорокоуст", about: "Щоденна молитва впродовж 40 днів", kind: true },
  { id: "m", title: "Молебень", about: "Окрема служба з проханням або подякою", date: true },
  { id: "p", title: "Панахида", about: "Заупокійна служба за спочилих", date: true, dead: true },
];

export const sums = [50, 100, 200, 500];
