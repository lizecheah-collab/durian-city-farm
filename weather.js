"use strict";
/*
 * Weather forecast for the farm (Bandar Seri Alam, Masai) for the booking page.
 *
 * Data: MET Norway Locationforecast 2.0 (https://api.met.no), free including commercial use,
 * licensed CC BY 4.0 — the booking page shows "Weather: MET Norway". Their terms ask for an
 * identifying User-Agent and for clients to respect the Expires header, so the forecast is
 * fetched at most about once an hour and kept in memory. If MET Norway is unreachable the last
 * forecast is served (up to 24 h old); otherwise the endpoint answers 503 and the page hides the card.
 *
 * GET /api/weather -> { ok, updated, points: [{ t, temp, s1, mm1, s6, mm6 }] }
 *   t: forecast time (ms, UTC); temp: °C; s1/mm1: next-hour symbol and rain (mm);
 *   s6/mm6: next-6-hours symbol and rain (mm). Symbols are MET codes without _day/_night.
 */
const LAT = 1.5, LON = 103.88; // Bandar Seri Alam, Masai (MET asks for at most 4 decimals)
const URL = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${LAT}&lon=${LON}`;
const USER_AGENT = "DurianCityFarm/1.0 https://www.duriancityfarm.com";
const MIN_REFRESH_MS = 30 * 60 * 1000;
const MAX_STALE_MS = 24 * 3600 * 1000;

let cache = null; // { body, fetchedAt, expiresAt, lastModified }
let inflight = null;

const sym = (s) => (s ? String(s).replace(/_(day|night|polartwilight)$/, "") : null);
const num = (n) => (typeof n === "number" && isFinite(n) ? Math.round(n * 10) / 10 : null);

function simplify(json) {
  const ts = (json && json.properties && json.properties.timeseries) || [];
  return ts.map((e) => {
    const d = e.data || {};
    const n1 = d.next_1_hours, n6 = d.next_6_hours;
    return {
      t: Date.parse(e.time),
      temp: num(d.instant && d.instant.details && d.instant.details.air_temperature),
      s1: n1 ? sym(n1.summary && n1.summary.symbol_code) : null,
      mm1: n1 ? num(n1.details && n1.details.precipitation_amount) : null,
      s6: n6 ? sym(n6.summary && n6.summary.symbol_code) : null,
      mm6: n6 ? num(n6.details && n6.details.precipitation_amount) : null,
    };
  }).filter((p) => isFinite(p.t));
}

async function refresh() {
  const headers = { "User-Agent": USER_AGENT, Accept: "application/json" };
  if (cache && cache.lastModified) headers["If-Modified-Since"] = cache.lastModified;
  const r = await fetch(URL, { headers, signal: AbortSignal.timeout(8000) });
  const now = Date.now();
  const exp = Date.parse(r.headers.get("expires") || "");
  const expiresAt = Math.max(now + MIN_REFRESH_MS, isFinite(exp) ? exp : 0);
  if (r.status === 304 && cache) { cache.expiresAt = expiresAt; cache.fetchedAt = now; return cache; }
  if (!r.ok) throw new Error("MET Norway " + r.status);
  const points = simplify(await r.json());
  if (!points.length) throw new Error("MET Norway: empty forecast");
  cache = { body: { ok: true, updated: new Date(now).toISOString(), points }, fetchedAt: now, expiresAt, lastModified: r.headers.get("last-modified") };
  return cache;
}

async function forecast() {
  if (cache && Date.now() < cache.expiresAt) return cache;
  if (!inflight) inflight = refresh().finally(() => { inflight = null; });
  try { return await inflight; }
  catch (e) {
    console.warn("[weather]", e.message);
    if (cache && Date.now() - cache.fetchedAt < MAX_STALE_MS) return cache;
    return null;
  }
}

function mount(app) {
  app.get("/api/weather", async (req, res) => {
    const c = await forecast();
    if (!c) return res.status(503).set("Cache-Control", "no-store").json({ ok: false, error: "weather_unavailable" });
    res.set("Cache-Control", "public, max-age=600").json(c.body);
  });
}

module.exports = { mount, simplify, _reset: () => { cache = null; inflight = null; } };
