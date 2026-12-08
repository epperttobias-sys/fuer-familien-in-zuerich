// Freizeitanlagen aus OpenStreetMap: Eisbahnen, Hallenbäder, Frei- und Seebäder, Schlittelwege (Kanton Zürich)
import { readFileSync, writeFileSync } from "node:fs";
import { alleGemeinden } from "./alle.mjs";
const G = alleGemeinden();
const names = Object.values(G).map(g => g.name);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\\\$&");
const re = `^(${names.map(esc).join("|")})( \\\\(ZH\\\\))?$`;
const BB = "(47.15,8.35,47.70,9.00)";
const q = `[out:json][timeout:240];(` +
  `nwr["leisure"="ice_rink"]${BB};nwr["sport"~"ice_skating|skating"]["leisure"~"sports_centre|pitch|stadium"]${BB};` +
  `nwr["leisure"~"sports_centre|water_park|swimming_area"]["sport"~"swimming"]${BB};nwr["leisure"~"water_park|swimming_area"]${BB};nwr["amenity"="public_bath"]${BB};` +
  `way["piste:type"="sled"]${BB};relation["piste:type"="sled"]${BB};` +
  `);out center tags;rel["boundary"="administrative"]["admin_level"="8"]["name"~"${re}"]${BB};out geom;`;
const hosts = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
async function ask(q) {
  for (let round = 0; round < 3; round++) { if (round) await new Promise(r => setTimeout(r, 45000));
    for (const h of hosts) { try { const r = await fetch(h, { method: "POST", headers: { "User-Agent": "Familienagenda/1.0 (github.com/epperttobias-sys/fuer-familien-in-zuerich)", "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q) });
      if (!r.ok) throw new Error(r.status); const j = await r.json(); console.log("ok", h); return j; } catch (e) { console.log("fehler", h, e.message); } } }
}
const data = await ask(q);
if (!data) { console.log("keine Daten, alte Liste bleibt"); process.exit(0); }
const bounds = [];
for (const e of data.elements) if (e.type === "relation" && e.tags && e.tags.boundary === "administrative") {
  bounds.push({ name: e.tags.name.replace(/ \(ZH\)$/, ""), segs: (e.members || []).filter(m => m.type === "way" && m.geometry && m.role !== "inner").map(m => m.geometry.map(p => [p.lon, p.lat])), inner: (e.members || []).filter(m => m.role === "inner" && m.geometry).map(m => m.geometry.map(p => [p.lon, p.lat])) });
}
const cross = (x, y, lines) => { let c = 0; for (const L of lines) for (let i = 1; i < L.length; i++) { const [x1, y1] = L[i - 1], [x2, y2] = L[i]; if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) c++; } return c; };
const codeOf = Object.fromEntries(Object.entries(G).map(([c, g]) => [g.name, c]));
const HALLE = /hallenbad|hallen-|hallenschwimm|indoor|wärmebad/i, FREI = /freibad|strandbad|seebad|flussbad|badi\b|badeanstalt|sommerbad|schwimmbad|gartenbad|weiherbad|badeplatz|badestelle|badesee|seeanlage|naturbad|weiher|strand|see\b|bad\b/i;
const SKIP = /lehrschwimm|schulschwimm|therapie|hotel|fitness|physio|reha|spital|klinik|privat|hammam|\bspa\b|thermal|sauna|wellness|frauenbad|männerbad|turnhalle|^keen$/i;
const ROLL = /bmx|skateboard|roller_skating|kick_scooter|cycling/;
const out = [], seen = new Set();
for (const e of data.elements) {
  const t = e.tags || {}; if (t.boundary === "administrative") continue;
  const c = e.center || e; if (c.lat == null) continue;
  if (["private", "no", "customers", "members"].includes(t.access)) continue;
  const n = t.name || t["piste:name"] || ""; if (SKIP.test(n)) continue;
  let k = [];
  if (t["piste:type"] === "sled") k = ["schlitteln"];
  else if (t.leisure === "ice_rink" || /ice_skating/.test(t.sport || "")) k = ["eis"];
  else if (ROLL.test(t.sport || "") || /pumptrack|skatepark|rollsport/i.test(n)) k = ["rollsport"];
  else if (!/swimming/.test(t.sport || "") && !["water_park", "swimming_area", "public_bath", "beach_resort"].includes(t.leisure || t.amenity)) continue;
  else {
    const indoor = t.indoor === "yes" || t.covered === "yes" || HALLE.test(n), outdoor = t.leisure === "swimming_area" || t.amenity === "public_bath" || FREI.test(n);
    if (indoor) k.push("hallenbad"); if (outdoor && !HALLE.test(n)) k.push("freibad"); if (/hallen.*frei|frei.*hallen/i.test(n)) k = ["hallenbad", "freibad"];
    if (!k.length) { if (!n) continue; k = ["hallenbad"]; }
  }
  if (!n && k[0] !== "schlitteln") continue;
  if (k[0] === "eis" && !n && !t.website) continue;
  const b = bounds.find(b => (cross(c.lon, c.lat, b.segs) + cross(c.lon, c.lat, b.inner)) % 2 === 1); if (!b || !codeOf[b.name]) continue;
  const key = (n || k[0]).toLowerCase().replace(/\W+/g, "") + b.name; if (seen.has(key)) continue; seen.add(key);
  // gleiche Anlage zweimal eingetragen (z. B. Halle und Aussenfeld, Bad mit zwei Namen): zusammenlegen
  const M = 111320, near = out.find(o => o.g === codeOf[b.name] && (o.k.includes(k[0]) || (k[0] !== "schlitteln" && o.k[0] !== "schlitteln" && o.k[0] !== "rollsport" && k[0] !== "rollsport" && (k[0] === "eis") === (o.k[0] === "eis"))) && Math.hypot((o.lat - c.lat) * M, (o.lon - c.lon) * M * 0.68) < 250);
  if (near) { near.k = [...new Set([...near.k, ...k])].sort((a, b) => a === "hallenbad" ? -1 : b === "hallenbad" ? 1 : 0); if (n.length > near.n.length && !/^(aussenfeld|hirslen)$/i.test(n)) near.n = n; if (!near.w) near.w = t.website || t["contact:website"] || ""; if (!near.oh) near.oh = t.opening_hours || ""; continue; }
  const nn = k[0] === "eis" && !/eis|curling/i.test(n) ? "Eisbahn " + n : k[0] === "schlitteln" ? (!n || /^schlittelweg$/i.test(n) ? "Schlittelweg " + b.name : /schlitt/i.test(n) ? n : "Schlittelweg " + n) : n;
  out.push({ n: nn, k, g: codeOf[b.name], gn: b.name, lat: +c.lat.toFixed(5), lon: +c.lon.toFixed(5),
    w: t.website || t["contact:website"] || t.url || "", oh: t.opening_hours || "", in: t.indoor === "yes" || HALLE.test(n) ? 1 : 0,
    op: t.operator || "", sp: t.sport || "", le: t.leisure || t.amenity || (t["piste:type"] ? "sled" : ""), sea: t.seasonal || "", len: t["piste:difficulty"] || "" });
}
out.sort((a, b) => a.k[0].localeCompare(b.k[0]) || a.n.localeCompare(b.n, "de"));
const cnt = {}; out.forEach(x => x.k.forEach(k => cnt[k] = (cnt[k] || 0) + 1)); console.log("anlagen:", out.length, JSON.stringify(cnt));
for (const x of out) console.log(x.k.join("+").padEnd(18), (G[x.g] || {}).name?.padEnd(22), x.n, "|", x.le, x.sp, x.w ? "W" : "", x.oh ? "OH" : "");
let manual = []; try { manual = JSON.parse(readFileSync("collect/freizeit-extra.json", "utf8")); } catch (e) {}
// Von Hand ergänzte, oft temporäre Angebote: Koordinaten über die Ortssuche von swisstopo (geo.admin.ch)
const today = new Date().toISOString().slice(0, 10);
for (const m of manual) {
  if (m.bis && m.bis < today) continue;
  if (m.lat == null) { try { const r = await fetch("https://api3.geo.admin.ch/rest/services/api/SearchServer?type=locations&sr=4326&limit=1&searchText=" + encodeURIComponent(m.ort || m.n + " " + m.gn), { headers: { "User-Agent": "Familienagenda/1.0" } });
    const j = await r.json(); const a = j.results && j.results[0] && j.results[0].attrs; if (a) { m.lat = +a.lat.toFixed(5); m.lon = +a.lon.toFixed(5); } console.log("geo", m.n, "->", a ? a.label.replace(/<[^>]+>/g, "") : "nicht gefunden"); } catch (e) { console.log("geo fehler", m.n, e.message); } }
  if (m.lat == null) continue;
  out.push({ n: m.n, k: m.k, g: codeOf[m.gn] || "", gn: m.gn, lat: m.lat, lon: m.lon, w: m.w || "", oh: m.oh || "", in: 0, op: "", sp: "", le: "extra", sea: "", len: "", von: m.von || "", bis: m.bis || "", t: m.t || "", q: m.q || "", tmp: 1 });
}
writeFileSync("site/freizeit.js", "window.FREIZEIT=" + JSON.stringify({ stand: new Date().toISOString().slice(0, 10), anlagen: out }) + ";\n");
