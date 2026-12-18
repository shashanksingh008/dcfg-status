import test from "node:test";
import assert from "node:assert/strict";
import { checkOne, combine } from "../check.mjs";

const quick = { waitMs: 0 };
const answers = (...list) => { let i = 0; return async () => { const next = list[i++]; if (next instanceof Error) throw next; return next; }; };

test("an address that answers is up", async () => {
  assert.equal(await checkOne("https://x.test", answers({ ok: true }), quick), "up");
});

test("one lost answer is tried again before anything counts as down", async () => {
  assert.equal(await checkOne("https://x.test", answers(new Error("reset"), { ok: true }), quick), "up");
  assert.equal(await checkOne("https://x.test", answers({ ok: false, status: 503 }, { ok: false, status: 503 }), quick), "down");
});

test("a slow answer counts as slow", async () => {
  const slow = async () => { await new Promise((r) => setTimeout(r, 30)); return { ok: true }; };
  assert.equal(await checkOne("https://x.test", slow, { ...quick, slowMs: 10 }), "slow");
});

test("no answer within the limit counts as down", async () => {
  // A server that never answers. The timer keeps this test running, as an open connection would.
  const never = (url, { signal }) => new Promise((_, reject) => {
    const open = setTimeout(() => {}, 5000);
    signal.addEventListener("abort", () => { clearTimeout(open); reject(signal.reason); });
  });
  assert.equal(await checkOne("https://x.test", never, { ...quick, limitMs: 20 }), "down");
});

test("a part is down when one of its addresses is down, and slow when one is slow", () => {
  assert.equal(combine(["up", "up"]), "up");
  assert.equal(combine(["up", "slow"]), "slow");
  assert.equal(combine(["slow", "down"]), "down");
});
