// Calculations for the DCFG status page. Only what visitors and members use; the admin panel is internal and watched by the live checks. Used by check.mjs (every 5 minutes on GitHub) and by index.html. No build step.
// Each part counts as working when all its addresses answer. Pages of the website are stored copies and stay up when the
// backend is down, so parts that need the backend also check a backend address. Small answers only: this runs every 5 minutes.
const SITE = "https://www.dcfg.net";
const BACKEND = "https://squid-app-jy6a7.ondigitalocean.app";
// Until /health is released (backend pull request 104), the published schedule shows that the backend reaches its database:
// it answers 500 when the database fails. Afterwards use `${BACKEND}/health` (or https://api.dcfg.net/health).
const DATABASE = `${BACKEND}/api/conference-schedules`;
export const SERVICES = [
  { name: "Website", detail: "Home page and information pages", urls: [`${SITE}/`] },
  { name: "Find a facilitator", detail: "Member search and map", urls: [`${SITE}/find-facilitators`, `${BACKEND}/facilitators/map-pins`] },
  { name: "Membership", detail: "Join and renew", urls: [`${SITE}/join`, DATABASE] },
  { name: "Conference registration", detail: "Registration and schedule", urls: [`${SITE}/conference/registration`, DATABASE] },
  { name: "Donations", detail: "Donate page", urls: [`${SITE}/donate`] },
  { name: "Member sign-in", detail: "Sign-in page", urls: [`${SITE}/login`] },
  { name: "Blog, podcasts and stories", detail: "Articles from the DCFG blog", urls: ["https://sandybrown-mongoose-544121.hostingersite.com/wp-json/wp/v2/posts?per_page=1&_fields=id"] },
];
export const KEEP_DAYS = 90;

const DAY = 86400000;
const dayOf = (date) => date.toISOString().slice(0, 10);
const clock = (date) => `${date.toISOString().slice(11, 16)} UTC`;

/** Working at 99.5% or more, slow or partly working down to 95%, down below that. Over 10% slow answers make a day slow. */
export const dayState = (ratio, slowShare = 0) => {
  if (ratio == null || Number.isNaN(Number(ratio))) return "none";
  if (ratio < 95) return "down";
  return ratio < 99.5 || slowShare > 10 ? "minor" : "up";
};

export const emptyDays = (now, days = KEEP_DAYS) => {
  const today = Date.parse(`${dayOf(now)}T00:00:00Z`);
  return Array.from({ length: days }, (_, i) => ({ date: dayOf(new Date(today - (days - 1 - i) * DAY)), state: "none" }));
};

export const durationText = (seconds) => {
  if (seconds < 60) return "less than a minute";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (!hours) return `${minutes} min`;
  return minutes ? `${hours} h ${minutes} min` : `${hours} h`;
};

export const overall = (services) => (services.some((s) => s.state === "down") ? "down" : services.some((s) => s.state === "minor") ? "minor" : "up");

/** Adds one round of checks ({ name: "up" | "slow" | "down" }) to the saved data and returns the new data. */
export const record = (saved, results, now = new Date()) => {
  const data = structuredClone(saved ?? { services: {}, incidents: [] });
  const today = dayOf(now);
  const oldest = dayOf(new Date(Date.parse(`${today}T00:00:00Z`) - (KEEP_DAYS - 1) * DAY));
  for (const [name, result] of Object.entries(results)) {
    const service = (data.services[name] ??= { state: "up", days: {} });
    const day = (service.days[today] ??= { checks: 0, up: 0, slow: 0 });
    day.checks += 1;
    if (result === "up") day.up += 1;
    if (result === "slow") day.slow += 1;
    for (const date of Object.keys(service.days)) if (date < oldest) delete service.days[date];
    const open = data.incidents.find((x) => x.service === name && !x.end);
    if (result === "down" && !open) data.incidents.push({ service: name, start: now.toISOString(), end: null });
    if (result !== "down" && open) open.end = now.toISOString();
    service.state = result === "down" ? "down" : result === "slow" ? "minor" : "up";
  }
  data.incidents = data.incidents.filter((x) => !x.end || x.end >= `${oldest}T00:00:00Z`);
  data.updated = now.toISOString();
  return data;
};

/** What the page shows: each part with its 90 bars and uptime, the incidents, and the worst state. */
export const view = (data, now = new Date(), days = KEEP_DAYS) => {
  const services = SERVICES.map(({ name, detail }) => {
    const saved = data?.services?.[name];
    const bars = emptyDays(now, days).map(({ date }) => {
      const day = saved?.days?.[date];
      return { date, state: day?.checks ? dayState((100 * (day.up + day.slow)) / day.checks, (100 * day.slow) / day.checks) : "none" };
    });
    const counted = Object.values(saved?.days ?? {});
    const checks = counted.reduce((sum, d) => sum + d.checks, 0);
    const good = counted.reduce((sum, d) => sum + d.up + d.slow, 0);
    return { name, detail, state: saved?.state ?? "none", days: bars, uptime: checks ? (100 * good) / checks : null };
  });
  const incidents = (data?.incidents ?? []).map((x) => {
    const start = new Date(x.start);
    return {
      date: dayOf(start), time: clock(start), title: `${x.service} was down`,
      text: x.end ? `Down for ${durationText((Date.parse(x.end) - start) / 1000)}, then working again.` : `Down since ${clock(start)}. We are working on it.`,
    };
  }).reverse();
  return { services, incidents, overall: overall(services.filter((s) => s.state !== "none")), updated: data?.updated ?? null };
};
