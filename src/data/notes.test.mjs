// Запуск: npm test
import assert from "node:assert/strict";
import { marks, notice, validate } from "../../supabase/functions/_shared/note.ts";
import { addDays, dayNumber, isDead, isDone, isDue, memorial } from "./notes.ts";

const s = { treba: "s", service_date: "2026-03-10" }; // проміжок захоплює переведення годинника
assert.equal(dayNumber(s, "2026-03-09"), 0);
assert.equal(dayNumber(s, "2026-03-10"), 1);
assert.equal(dayNumber(s, addDays(s.service_date, 39)), 40);
assert.equal(dayNumber(s, addDays(s.service_date, 40)), 0);
assert.equal(dayNumber({ ...s, treba: "z" }, "2026-03-10"), 1);
assert.equal(dayNumber({ ...s, treba: "z" }, "2026-03-11"), 0);
assert.equal(addDays("2026-12-31", 1), "2027-01-01");
assert.equal(isDead({ treba: "s", kind: "u" }), true);
assert.equal(isDead({ treba: "s", kind: "z" }), false);
assert.equal(isDead({ treba: "p" }), true);
assert.equal(isDead({ treba: "m" }), false);
assert.deepEqual(memorial("2026-12-01", "2026-12-27"), { ninth: "2026-12-09", fortieth: "2027-01-09", anniversary: "2027-12-01" });
assert.equal(memorial("2020-12-27", "2026-12-27").anniversary, "2026-12-27");
assert.equal(memorial("2020-03-05", "2026-12-27").anniversary, "2027-03-05");
assert.equal(memorial("2024-02-29", "2026-12-27").anniversary, "2027-03-01");

// перенесення непрочитаних
const z = { treba: "z", service_date: "2026-12-20", done: [] };
assert.equal(isDue(z, "2026-12-27", "2026-12-27"), true);
assert.equal(isDue(z, "2026-12-26", "2026-12-27"), false);
assert.equal(isDue({ ...z, done: ["2026-12-21"] }, "2026-12-27", "2026-12-27"), false);
assert.equal(isDue({ ...z, done: ["2026-12-27"] }, "2026-12-27", "2026-12-27"), true);
assert.equal(isDone({ treba: "s", done: ["2026-12-26"] }, "2026-12-27"), false);

// правила форми: ті самі файли працюють на сервері
const now = "2026-12-27";
const good = { id: "3f0c8a52-6f0e-4b0a-9c57-0d4a8a1f2b3c", treba: "z", names: ["Івана"], amount: 0, agree: true };
const field = (x) => validate({ ...good, ...x }, now).field;
for (const names of [["Мар’яни"], ["Мар'яни"], ["Анни-Марії"], ["прот. Івана"], ["немовляти Ґалини"], [" Івана  Петра "], ["Й\u0438\u0306"]]) assert.equal(field({ names }), undefined, names[0]);
for (const [m] of marks) for (const n of [`${m} Івана`, `${m}Івана`]) assert.equal(field({ names: [n] }), undefined, n);
for (const name of ["н.пр.evil.example", "<img src=x onerror=alert(1)>", "https://evil.example", "evil.example", "'; drop table notes;--", "=cmd()", "Іван1", "И\u202Eван", "а\u0301\u0301\u0301\u0301", "\u0000", "", "я".repeat(61), 5, null, {}, ["Івана"]]) {
  assert.equal(field({ names: [name] }), "names", String(name));
}
for (const names of [[], "Івана", null, Array(11).fill("Івана"), { length: 1, 0: "Івана" }]) assert.equal(field({ names }), "names");
for (const amount of [-1, 0.5, 100001, "100", NaN, Infinity, [], {}]) assert.equal(field({ amount }), "sum", String(amount));
for (const treba of ["x", "__proto__", "constructor", "toString", "", null, ["z"]]) assert.equal(field({ treba }), "treba");
for (const id of ["1", null, good.id + " ", good.id.toUpperCase()]) assert.equal(field({ id }), "treba");
for (const date of ["2026-12-26", "2026-02-31", "2028-01-01", "tomorrow", 5]) assert.equal(field({ treba: "m", date }), "date", String(date));
assert.equal(validate({ ...good, treba: "m", date: "2027-01-05" }, now).note.date, "2027-01-05");
assert.equal(validate({ ...good, date: "2020-01-01" }, now).note.date, now); // без поля дати чужа дата ігнорується
for (const kind of [undefined, null, "", "x", ["z"]]) assert.equal(field({ treba: "s", kind }), "kind");
for (const agree of ["true", false, undefined]) assert.equal(field({ agree }), "agree");
for (const x of [null, 1, "x", []]) assert.equal(validate(x, now).field, "treba");
assert.doesNotMatch(notice(validate({ ...good, treba: "s", kind: "u", amount: 50 }, now).note, "https://x"), /Івана/); // імена не йдуть у Telegram

console.log("ok");
