import { titles, type TrebaId } from "../../supabase/functions/_shared/note.ts";

export type { TrebaId };

export interface Treba {
  id: TrebaId;
  title: string;
  about: string;
  /** показувати поле «Бажана дата» */
  date?: boolean;
  /** питати, за живих чи за спочилих */
  kind?: boolean;
  /** поминання спочилих: чорний бланк, інші приклади імен */
  dead?: boolean;
}

// Назви лежать у спільному файлі з сервером; назви й пояснення ще має погодити настоятель
export const treby: Treba[] = [
  { id: "z", title: titles.z, about: "За живих, на літургії" },
  { id: "a", title: titles.a, about: "За живих, під час акафіста" },
  { id: "u", title: titles.u, about: "За спочилих, на літургії", dead: true },
  { id: "s", title: titles.s, about: "Щодня впродовж 40 днів, за живих або спочилих", kind: true },
  { id: "m", title: titles.m, about: "Перед дорогою, операцією, іспитом або щоб подякувати", date: true },
  { id: "p", title: titles.p, about: "За спочилих: на дев’ятий і сороковий день, на роковини", date: true, dead: true },
];

export const sums = [50, 100, 200, 500];
