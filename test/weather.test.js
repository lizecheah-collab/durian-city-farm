"use strict";
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "dcf-wx-"));
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "test-password";

/* Fake MET Norway: count calls, choose the reply per test */
let metCalls = 0, metReply = null, lastHeaders = null;
const realFetch = globalThis.fetch;
globalThis.fetch = (url, opt) => {
  if (String(url).startsWith("https://api.met.no/")) {
    metCalls++; lastHeaders = (opt && opt.headers) || {};
    return Promise.resolve(metReply());
  }
  return realFetch(url, opt);
};
const sample = {
  properties: { timeseries: [
    { time: "2026-12-01T01:00:00Z", data: { instant: { details: { air_temperature: 25.4 } }, next_1_hours: { summary: { symbol_code: "lightrain_day" }, details: { precipitation_amount: 0.3 } }, next_6_hours: { summary: { symbol_code: "rainshowers_day" }, details: { precipitation_amount: 2.1 } } } },
    { time: "2026-12-04T00:00:00Z", data: { instant: { details: { air_temperature: 24.4 } } } },
  ] },
};
const ok = () => new Response(JSON.stringify(sample), { status: 200, headers: { "content-type": "application/json", expires: new Date(Date.now() + 3600e3).toUTCString(), "last-modified": new Date().toUTCString() } });

const { app } = require("../server.js");
const weather = require("../weather.js");
let server, base;
before(() => new Promise((r) => { server = app.listen(0, () => { base = "http://127.0.0.1:" + server.address().port; r(); }); }));
after(() => { server.closeAllConnections(); server.close(); });
beforeEach(() => { weather._reset(); metCalls = 0; });

test("weather endpoint simplifies MET Norway data and identifies itself", async () => {
  metReply = ok;
  const r = await realFetch(base + "/api/weather");
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.ok, true);
  assert.equal(j.points.length, 2);
  assert.deepEqual(j.points[0], { t: Date.parse("2026-12-01T01:00:00Z"), temp: 25.4, s1: "lightrain", mm1: 0.3, s6: "rainshowers", mm6: 2.1 });
  assert.equal(j.points[1].s1, null);
  assert.match(lastHeaders["User-Agent"], /duriancityfarm\.com/);
});

test("weather is cached instead of calling MET Norway on every visit", async () => {
  metReply = ok;
  await realFetch(base + "/api/weather");
  await realFetch(base + "/api/weather");
  await realFetch(base + "/api/weather");
  assert.equal(metCalls, 1);
});

test("weather endpoint returns 503 when MET Norway is unavailable and nothing is cached", async () => {
  metReply = () => new Response("down", { status: 500 });
  const r = await realFetch(base + "/api/weather");
  assert.equal(r.status, 503);
  assert.equal((await r.json()).ok, false);
});

test("booking page includes the forecast card", async () => {
  const h = await (await realFetch(base + "/book.html")).text();
  assert.ok(h.includes('id="wx"') && h.includes("function renderWx") && h.includes("MET Norway"));
});
