import assert from "node:assert/strict";
import "../src/en-casa/plan.js";
const { calculate } = globalThis.DogkerPlan;
const b = (service, start, end = start, time = "10:00") => ({ service, start, end, time });
assert.equal(calculate([b("visit60", "2026-12-07")]).total, 65000);
assert.equal(calculate([b("visit60", "2026-12-07", "2026-12-13")]).total, 7 * 59000);
assert.equal(calculate([b("night", "2026-12-07", "2026-12-14")]).total, 7 * 179000);
assert.equal(calculate([b("visit60", "2026-12-07"), b("visit60", "2026-12-07")]).valid, false);
console.log("en-casa OK");
