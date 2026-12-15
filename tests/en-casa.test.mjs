import assert from "node:assert/strict";
import "../src/en-casa/plan.js";
const { calculate } = globalThis.DogkerPlan;
const b = (service, start, end = start, time = "10:00") => ({ service, start, end, time });
assert.equal(calculate([b("visit60", "2026-12-07")]).total, 50000);
assert.equal(calculate([b("visit120", "2026-12-07")]).total, 80000);
assert.equal(calculate([b("night", "2026-12-07", "2026-12-14")]).total, 7 * 125000);
assert.equal(calculate([b("visit60", "2026-12-07", "2026-12-13")]).total, 7 * 50000);
assert.equal(calculate([b("visit60", "2026-12-07"), b("visit60", "2026-12-07")]).valid, false); // se cruzan
const two = [b("visit60", "2026-12-07"), b("visit120", "2026-12-07", "2026-12-07", "15:00")];
assert.equal(calculate(two).total, 130000);
assert.equal(calculate([...two, b("visit60", "2026-12-07", "2026-12-07", "18:00")]).valid, false); // tercera visita del día
console.log("en-casa OK");
