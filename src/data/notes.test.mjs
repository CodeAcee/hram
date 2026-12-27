// Запуск: npm test
import assert from "node:assert/strict";
import { addDays, dayNumber, isDead, memorial } from "./notes.ts";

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
console.log("ok");
