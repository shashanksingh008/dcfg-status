// Checks each part of the DCFG website (status.js lists them) and adds the results to status.json.
// Runs every 5 minutes on GitHub (.github/workflows/check.yml): node check.mjs status.json
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { SERVICES, record } from "./status.js";

/** "up", "slow" (answered, but slower than slowMs) or "down" (no good answer in `tries` attempts). */
export const checkOne = async (url, fetchFn = fetch, { slowMs = 5000, limitMs = 15000, tries = 2, waitMs = 20000 } = {}) => {
  for (let attempt = 1; attempt <= tries; attempt++) {
    const started = Date.now();
    try {
      const answer = await fetchFn(url, { signal: AbortSignal.timeout(limitMs), headers: { "user-agent": "DCFG status check" }, cache: "no-store" });
      if (answer.ok) return Date.now() - started > slowMs ? "slow" : "up";
    } catch {
      // counted as a failed attempt
    }
    if (attempt < tries) await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  return "down";
};

/** A part is down when one of its addresses is down, slow when one is slow. */
export const combine = (results) => (results.includes("down") ? "down" : results.includes("slow") ? "slow" : "up");

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2] || "status.json";
  const saved = await readFile(file, "utf8").then(JSON.parse, () => undefined);
  const results = Object.fromEntries(await Promise.all(SERVICES.map(async (s) => [s.name, combine(await Promise.all(s.urls.map((url) => checkOne(url))))])));
  await writeFile(file, JSON.stringify(record(saved, results)));
  for (const [name, result] of Object.entries(results)) console.log(`${name}: ${result}`);
}
