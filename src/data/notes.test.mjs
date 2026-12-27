// Запуск: npm test
import assert from "node:assert/strict";
import { addDays, dayNumber, isDead } from "./notes.ts";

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
console.log("ok");
