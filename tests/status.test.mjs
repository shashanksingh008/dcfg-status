import test from "node:test";
import assert from "node:assert/strict";
import { dayState, durationText, emptyDays, overall, record, view } from "../status.js";

const at = (iso) => new Date(iso);
const results = (website, search) => ({ Website: website, "Find a facilitator": search });

test("a day is working, slow or down by its share of good checks, and unknown without checks", () => {
  assert.deepEqual([100, 99.6, 99, 90, null, undefined, NaN].map((r) => dayState(r)), ["up", "up", "minor", "down", "none", "none", "none"]);
  assert.equal(dayState(100, 20), "minor", "many slow answers make a day slow");
});

test("without checks every bar says there is no data yet", () => {
  const days = emptyDays(at("2026-12-18T15:30:00Z"), 90);
  assert.equal(days.length, 90);
  assert.deepEqual(days.at(-1), { date: "2026-12-18", state: "none" });
  assert.equal(days[0].date, "2026-09-20");
});

test("each check is counted per day, and an outage opens and closes an incident", () => {
  let data = record(undefined, results("up", "up"), at("2026-12-17T09:00:00Z"));
  data = record(data, results("up", "down"), at("2026-12-17T09:05:00Z"));
  data = record(data, results("up", "down"), at("2026-12-17T09:10:00Z"));
  data = record(data, results("up", "up"), at("2026-12-17T10:35:00Z"));
  assert.deepEqual(data.services["Find a facilitator"].days["2026-12-17"], { checks: 4, up: 2, slow: 0 });
  assert.deepEqual(data.incidents, [{ service: "Find a facilitator", start: "2026-12-17T09:05:00.000Z", end: "2026-12-17T10:35:00.000Z" }]);

  const page = view(data, at("2026-12-18T12:00:00Z"), 3);
  const search = page.services.find((s) => s.name === "Find a facilitator");
  assert.equal(search.state, "up");
  assert.deepEqual(search.days.map((d) => d.state), ["none", "down", "none"]);
  assert.equal(search.uptime, 50);
  assert.deepEqual(page.incidents, [{ date: "2026-12-17", time: "09:05 UTC", title: "Find a facilitator was down", text: "Down for 1 h 30 min, then working again." }]);
});

test("an outage still going on says so, and the page names the worst state", () => {
  const data = record(record(undefined, results("up", "up")), results("down", "slow"), at("2026-12-18T11:50:00Z"));
  const page = view(data, at("2026-12-18T12:00:00Z"), 3);
  assert.equal(page.overall, "down");
  assert.equal(page.services.find((s) => s.name === "Find a facilitator").state, "minor");
  assert.deepEqual(page.services.map((s) => s.name), ["Website", "Find a facilitator", "Membership", "Conference registration", "Donations", "Member sign-in", "Blog, podcasts and stories"], "the internal admin panel is not shown");
  assert.equal(page.services.find((s) => s.name === "Donations").state, "none", "a part without checks says so");
  assert.equal(page.incidents[0].text, "Down since 11:50 UTC. We are working on it.");
});

test("only the last 90 days are kept", () => {
  let data = record(undefined, results("up", "up"), at("2026-09-01T00:00:00Z"));
  data = record(data, results("up", "up"), at("2026-12-18T00:00:00Z"));
  assert.deepEqual(Object.keys(data.services.Website.days), ["2026-12-18"]);
});

test("durations read like a person would say them", () => {
  assert.deepEqual([45, 60, 5400, 90000].map(durationText), ["less than a minute", "1 min", "1 h 30 min", "25 h"]);
});

test("the worst state of all parts wins", () => {
  assert.equal(overall([{ state: "up" }, { state: "minor" }]), "minor");
  assert.equal(overall([{ state: "minor" }, { state: "down" }]), "down");
});
