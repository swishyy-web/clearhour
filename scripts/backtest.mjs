/**
 * Backtest: how much would ClearHour have helped on every day of a full year?
 *
 *   npm run backtest
 *
 * It downloads real hourly data for eight cities (free, no key), runs the same planner the app uses for each
 * profile in the app, and writes src/data/backtest.json. Cities and dates were fixed before the first run.
 *
 * Two ways of choosing the start time are scored on what the air and heat then did:
 *   sameDay   picks with that day's own data, so it is the most a perfect forecast could give
 *   dayBefore picks with only the previous day's data, a deliberately crude stand-in for a forecast
 *
 * After the first run we found that the model's dust looks too high in Riyadh (see README), so the totals are
 * also saved without the two Saudi cities. All eight cities stay in the main result.
 *
 * The Saudi midday work ban is left out, so obeying the law is never counted as a benefit of the app.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const FROM = "2025-12-01", TO = "2026-11-30";
const CITIES = [
  ["Riyadh", 24.68773, 46.72185], ["Jeddah", 21.49012, 39.18624],
  ["Cairo", 30.06263, 31.24967], ["Karachi", 24.8608, 67.0104],
  ["Delhi", 28.65195, 77.23149], ["Dhaka", 23.7104, 90.40744],
  ["Lagos", 6.45407, 3.39467], ["Mexico City", 19.42847, -99.12766],
];

const vite = await createServer({
  root, configFile: false, appType: "custom", logLevel: "error",
  server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true },
  resolve: { alias: { "@": `${root}/src` } },
});
const { mergeHours } = await vite.ssrLoadModule("/src/lib/openmeteo.ts");
const { dayHours, bestWindow, evaluateWindow } = await vite.ssrLoadModule("/src/lib/planner.ts");
const { PRESETS } = await vite.ssrLoadModule("/src/lib/presets.ts");

const cache = `${root}/.backtest`;
mkdirSync(cache, { recursive: true });
async function load(name, url) {
  const file = `${cache}/${name}.json`;
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
  const data = await res.json();
  writeFileSync(file, JSON.stringify(data));
  return data;
}

const blank = () => ({ days: 0, planned: 0, sameDay: 0, dayBefore: 0, plannedAvoid: 0, sameDayAvoid: 0, dayBeforeAvoid: 0, moreDust: 0, noGood: 0 });
const add = (t, r) => Object.keys(t).forEach((k) => { t[k] += r[k]; });
const cut = (a, b) => Math.round((1 - b / a) * 1000) / 10;
const report = (t) => ({
  days: t.days,
  doseCut: cut(t.planned, t.sameDay), doseCutDayBefore: cut(t.planned, t.dayBefore),
  avoidPlanned: t.plannedAvoid, avoidSameDay: t.sameDayAvoid, avoidDayBefore: t.dayBeforeAvoid,
  /** Days when the advice meant breathing in more PM2.5, to escape heat or another pollutant. */
  moreDustDays: t.moreDust,
  /** Days when even the best start still had an Avoid hour. */
  noGoodDays: t.noGood,
});

const SUSPECT = ["Riyadh", "Jeddah"];
const all = blank(), withoutSaudi = blank();
const people = PRESETS.map((p) => ({ name: p.name, cities: {}, total: blank() }));
for (const [city, latitude, longitude] of CITIES) {
  const q = `latitude=${latitude}&longitude=${longitude}&timezone=auto&start_date=${FROM}&end_date=${TO}`;
  const air = await load(`${city}-air`, `https://air-quality-api.open-meteo.com/v1/air-quality?${q}&hourly=pm2_5,pm10,ozone,us_aqi_pm10,us_aqi_ozone`);
  const weather = await load(`${city}-weather`, `https://archive-api.open-meteo.com/v1/archive?${q}&hourly=temperature_2m,relative_humidity_2m`);
  const byDay = Map.groupBy(mergeHours(air, weather), (h) => h.time.slice(0, 10));
  const dates = [...byDay.keys()].filter((d) => byDay.get(d).length === 24).sort();
  PRESETS.forEach(({ profile, plan }, i) => {
    const t = blank();
    const rate = (date) => dayHours({ place: { countryCode: "" }, hours: byDay.get(date) }, date, profile);
    for (let d = 1; d < dates.length; d++) {
      if (Date.parse(dates[d]) - Date.parse(dates[d - 1]) !== 864e5) continue;
      const today = rate(dates[d]);
      const planned = evaluateWindow(today, plan.start, plan.duration, profile);
      const same = bestWindow(today, plan, profile);
      const guess = evaluateWindow(today, bestWindow(rate(dates[d - 1]), plan, profile).start, plan.duration, profile);
      add(t, {
        days: 1, planned: planned.doseUg, sameDay: same.doseUg, dayBefore: guess.doseUg,
        plannedAvoid: planned.avoidHours, sameDayAvoid: same.avoidHours, dayBeforeAvoid: guess.avoidHours,
        moreDust: same.doseUg > planned.doseUg + 1e-9 ? 1 : 0, noGood: same.avoidHours > 0 ? 1 : 0,
      });
    }
    people[i].cities[city] = report(t);
    add(people[i].total, t);
    add(all, t);
    if (!SUSPECT.includes(city)) add(withoutSaudi, t);
  });
}
await vite.close();

const out = { from: FROM, to: TO, all: report(all), withoutSaudi: report(withoutSaudi), people: people.map((p) => ({ name: p.name, total: report(p.total), cities: p.cities })) };
writeFileSync(`${root}/src/data/backtest.json`, `${JSON.stringify(out, null, 1)}\n`);
console.log(out.all, "Without the Saudi cities:", out.withoutSaudi);
for (const p of out.people) {
  console.log(`\n${p.name}`);
  console.table({ ...p.cities, ALL: p.total });
}
