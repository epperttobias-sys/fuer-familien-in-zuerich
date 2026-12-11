// Ausflugsziele aus OpenStreetMap für die Region (Bezirke Uster, Meilen, Pfäffikon, Hinwil)
import { readFileSync, writeFileSync } from "node:fs";
import { alleGemeinden } from "./alle.mjs";
import { wdTags, fillSites } from "./web.mjs";
const G = alleGemeinden();
const names = Object.values(G).map(g => g.name), code = Object.fromEntries(Object.entries(G).map(([c, g]) => [g.name, c]));
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\\\$&");
const re = `^(${names.map(esc).join("|")})( \\\\(ZH\\\\))?$`;
const BB = "(47.15,8.35,47.70,9.00)";
const q = `[out:json][timeout:240];(` +
  `nwr["tourism"~"^(zoo|museum|theme_park|attraction|viewpoint|aquarium)$"]["name"]${BB};` +
  `nwr["historic"~"^(castle|ruins|fort)$"]["name"]${BB};` +
  `nwr["man_made"="tower"]["tower:type"="observation"]${BB};` +
  `nwr["leisure"~"^(miniature_golf|trampoline_park|amusement_arcade|ice_rink|adventure_park|high_ropes_course)$"]["name"]${BB};` +
  `nwr["leisure"="sports_centre"]["sport"~"climbing|bouldering"]["name"]${BB};` +
  `nwr["animal_keeping"]["name"]["access"!="private"]${BB};nwr["farm"="petting_zoo"]${BB};` +
  `nwr["leisure"="firepit"]["name"]${BB};nwr["amenity"="bbq"]["name"]${BB};` +
  `nwr["leisure"~"^(bowling_alley|indoor_play)$"]["name"]${BB};nwr["leisure"="playground"]["indoor"="yes"]["name"]${BB};` +
  `rel["route"~"^(hiking|foot)$"]["name"~"märli|märchen|erlebnis|barfuss|themenweg|lehrpfad|sagen|zwergenweg|wichtel|planeten|naturpfad|waldpfad|kinderweg|familienweg|hörpfad|rätsel|entdecker",i]${BB};` +
  `nwr["highway"~"^(path|footway|track)$"]["name"~"barfuss|erlebnispfad|märliweg|walderlebnis",i]${BB};` +
  // Secondhand für Kinder (Kinderkleiderbörsen): nur Gebrauchtware, keine Läden mit Neuware
  `nwr["shop"~"^(second_hand|charity)$"]["name"]${BB};` +
  `nwr["shop"~"^(clothes|baby_goods|toys|shoes)$"]["second_hand"~"^(only|yes)$"]["name"]${BB};` +
  `nwr["shop"]["name"~"kinder.*b(ö|oe)rse|kinderbrocki|chinder.*b(ö|oe)rse|kinder.?second|second.?hand.*kind",i]${BB};` +
  `);out center tags;rel["boundary"="administrative"]["admin_level"="8"]["name"~"${re}"]${BB};out geom;`;
const hosts = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
let data;
for (let round = 0; round < 4 && !data; round++) { if (round) await new Promise(r => setTimeout(r, 45000));
for (const h of hosts) {
  try { const r = await fetch(h, { method: "POST", headers: { "User-Agent": "Familienagenda/1.0 (github.com/epperttobias-sys/fuer-familien-in-zuerich)", "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q) });
    if (!r.ok) throw new Error(r.status); data = await r.json(); console.log("ok", h); break; } catch (e) { console.log("fehler", h, e.message); }
}}
if (!data) { console.log("keine Daten, alte Liste bleibt"); process.exit(0); }
const bounds = [];
for (const e of data.elements) if (e.type === "relation" && e.tags && e.tags.boundary === "administrative")
  bounds.push({ name: e.tags.name.replace(/ \(ZH\)$/, ""), segs: (e.members || []).filter(m => m.type === "way" && m.geometry).map(m => m.geometry.map(p => [p.lon, p.lat])) });
const cross = (x, y, lines) => { let c = 0; for (const L of lines) for (let i = 1; i < L.length; i++) { const [x1, y1] = L[i - 1], [x2, y2] = L[i]; if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) c++; } return c; };
const SKIP = /^(ente|gans|huhn|hahn|pfau|ziege|esel|schaf|kuh|pferd)$|triebwagen|güterwagen|personenwagen|lokomotive|friedhof|denkmal|gedenk|grab|wegkreuz|bildstock|brunnen$|kapelle|kirche|parkplatz|bushaltestelle|haltestelle|hotel|restaurant|tankstelle|swisscom|antenne|funkturm|sendeturm|wasserturm|hochspannung|stall\b|schützenhaus/i;
const WEG = /märli|märchen|erlebnis(weg|pfad)|barfuss|themenweg|lehrpfad|sagenweg|zwergenweg|wichtel|planetenweg|naturpfad|waldpfad|kinderweg|familienweg|hörpfad|rätselweg|entdeckerweg/i;
const KIDS = /kind|kids|chind|baby|bébé|bebe|knirps|zwerg|enfant|zwärg|stork|storch|tschüttel|bambini|bimbi/i, KB = /kinder.*b(ö|oe)rse|kinderbrocki|chinder.*b(ö|oe)rse|kinder.?second|second.?hand.*kind/i;
function kind(t) {
  if (t.shop) {
    const sh = t.shop === "second_hand" || t.shop === "charity" || /^(only|yes)$/.test(t.second_hand || "");
    const kids = KIDS.test(t.name || "") || /children|babies/.test(t.clothes || "") || t.shop === "baby_goods" || t.shop === "toys";
    if (/brokids|förderangebot|brocki$/i.test(t.name || "") && !KB.test(t.name || "")) return null;
    return (sh && kids) || KB.test(t.name || "") ? "boerse" : null;
  }
  if (t.route || t.highway) return /bahn|zug|velo|bike|dvzo|=>/i.test(t.name || "") ? null : "weg";
  if (t.leisure === "bowling_alley" || t.leisure === "indoor_play" || t.leisure === "trampoline_park" || (t.leisure === "playground" && t.indoor === "yes")) return "indoor";
  if (t.tourism === "attraction" && WEG.test(t.name || "")) return "weg";
  if (t.man_made === "tower") return "aussicht";
  if (t.tourism === "zoo" || t.tourism === "aquarium" || t.farm === "petting_zoo" || (t.animal_keeping && /tier|zoo|alpaka|lama|esel|ponny|pony|streichel|wildpark|vogel/i.test(t.name || ""))) return "tiere";
  if (t.tourism === "museum") return "museum";
  if (t.tourism === "theme_park" || t.leisure) return t.leisure === "firepit" ? "feuer" : "erlebnis";
  if (t.amenity === "bbq") return "feuer";
  if (t.historic) return "burg";
  if (t.tourism === "viewpoint" || t.man_made === "tower") return "aussicht";
  if (t.tourism === "attraction") return "sehens";
  return null;
}
const INDOOR = new Set(["museum", "indoor"]);
const out = []; const seen = new Set();
for (const e of data.elements) {
  if (e.type === "relation" && e.tags && e.tags.boundary === "administrative") continue;
  const t = e.tags || {}, c = e.center || e; if (c.lat == null) continue;
  let name = t.name || (t.man_made === "tower" ? "Aussichtsturm" : ""); if (!name || SKIP.test(name)) continue;
  if (["private", "no"].includes(t.access)) continue;
  const k = kind(t); if (!k) continue;
  const b = bounds.find(b => cross(c.lon, c.lat, b.segs) % 2 === 1); if (!b || !code[b.name]) continue;
  const key = name.toLowerCase().replace(/\W+/g, "") + b.name; if (seen.has(key)) continue; seen.add(key);
  const wp = t.wikipedia && /^de:/.test(t.wikipedia) ? "https://de.wikipedia.org/wiki/" + encodeURIComponent(t.wikipedia.slice(3).replace(/ /g, "_")) : "";
  const indoor = INDOOR.has(k) || t.indoor === "yes" || t.leisure === "trampoline_park" || t.leisure === "amusement_arcade" || t.leisure === "sports_centre" || t.leisure === "ice_rink" ? 1 : 0;
  out.push({ g: code[b.name], k, n: name, lat: +c.lat.toFixed(5), lon: +c.lon.toFixed(5), d: (t.description || "").slice(0, 200),
    w: t.website || t["contact:website"] || t.url || "", _wd: wdTags(t), wp, oh: t.opening_hours || "", in: indoor, fee: t.fee === "no" ? 0 : t.fee === "yes" ? 1 : null, ...(k === "boerse" ? { bt: "laden", in: 1 } : {}) });
}
// Von Hand recherchierte Ziele mit Quelle (collect/ausflug-extra.json): ergänzen einen gleichnamigen Eintrag oder kommen neu dazu
let extra = []; try { extra = JSON.parse(readFileSync("collect/ausflug-extra.json", "utf8")); } catch (e) {}
const nz = s => s.toLowerCase().replace(/[^a-z0-9äöü]/g, "");
const todayX = new Date().toISOString().slice(0, 10);
for (const m of extra) {
  if (m.bis && m.bis < todayX) continue;
  const g = code[m.gn]; if (!g) { console.log("extra: Gemeinde unbekannt", m.gn); continue; }
  const hit = m.merge ? out.find(z => z.g === g && (nz(z.n) === nz(m.merge) || nz(z.n).includes(nz(m.merge)))) : null;
  if (hit) { Object.assign(hit, { n: m.n, t: m.t, q: m.q || "", ok: 1 }); if (m.k) hit.k = m.k; if (m.w) hit.w = m.w; if (m.fee != null) hit.fee = m.fee; if (m.gk) hit.gk = 1; if (m.in != null) hit.in = m.in; console.log("extra ergänzt:", hit.n); continue; }
  if (m.merge) { console.log("extra: nicht gefunden zum Ergänzen", m.merge, m.gn); }
  if (m.lat == null && m.ort) { try { const r = await fetch("https://api3.geo.admin.ch/rest/services/api/SearchServer?type=locations&sr=4326&limit=1&searchText=" + encodeURIComponent(m.ort), { headers: { "User-Agent": "Familienagenda/1.0" } });
    const j = await r.json(); const a = j.results && j.results[0] && j.results[0].attrs; if (a) { m.lat = +a.lat.toFixed(5); m.lon = +a.lon.toFixed(5); } console.log("geo", m.n, "->", a ? a.label.replace(/<[^>]+>/g, "") : "nicht gefunden"); } catch (e) { console.log("geo fehler", m.n); } }
  if (m.lat == null) continue;
  out.push({ g, k: m.k, n: m.n, lat: m.lat, lon: m.lon, d: "", w: m.w || "", wp: "", oh: "", in: m.in || 0, fee: m.fee ?? null, t: m.t, q: m.q || "", ok: 1, ...(m.gk ? { gk: 1 } : {}), ...(m.sz ? { sz: m.sz } : {}), ...(m.bt ? { bt: m.bt } : {}), ...(m.von ? { von: m.von, bis: m.bis } : {}) });
}
// Secondhand-Börsen: OSM-Eintrag weg, wenn ein recherchierter Eintrag (mit Quelle) im Umkreis von 150 m liegt
{ const near = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 75) < 0.15;
  const rec = out.filter(z => z.k === "boerse" && z.ok);
  for (let i = out.length - 1; i >= 0; i--) { const z = out[i]; if (z.k === "boerse" && !z.ok && rec.some(r => near(r, z))) { console.log("boerse doppelt, OSM weg:", z.n); out.splice(i, 1); } }
  out.filter(z => z.k === "boerse" && !z.ok).forEach(z => console.log("boerse OSM:", z.n, z.g)); }
out.sort((a, b) => a.k.localeCompare(b.k) || a.n.localeCompare(b.n, "de"));
const cnt = {}; out.forEach(x => cnt[x.k] = (cnt[x.k] || 0) + 1);
console.log("ausflugsziele:", out.length, JSON.stringify(cnt));
await fillSites(out);
writeFileSync("site/ausflug.js", "window.AUSFLUG=" + JSON.stringify({ stand: new Date().toISOString().slice(0, 10), ziele: out }) + ";\n");
