// Test: Fläche und Anzahl Spielgeräte von Spielplätzen in einem Ausschnitt (OpenStreetMap)
const BB = process.env.BB || "(47.37,8.36,47.42,8.47)";
const q = `[out:json][timeout:120];(way["leisure"="playground"]${BB};relation["leisure"="playground"]${BB};node["leisure"="playground"]${BB};);out geom tags;node["playground"]${BB};out;`;
let j;
for (const h of ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]) {
  try { const r = await fetch(h, { method: "POST", headers: { "User-Agent": "Familienagenda/1.0 (github.com/epperttobias-sys/fuer-familien-in-zuerich)", "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q) }); if (!r.ok) throw new Error(r.status); j = await r.json(); console.log("ok", h); break; } catch (e) { console.log("fehler", h, e.message); }
}
const M = 111320, mx = la => M * Math.cos(la * Math.PI / 180);
const ring = g => g.map(p => [p.lon, p.lat]);
const area = r => { let s = 0; const la = r[0][1]; for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; s += (x1 * mx(la)) * (y2 * M) - (x2 * mx(la)) * (y1 * M); } return Math.abs(s / 2); };
const inside = (x, y, r) => { let c = 0; for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [x1, y1] = r[i], [x2, y2] = r[k]; if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) c++; } return c % 2 === 1; };
const eq = j.elements.filter(e => e.type === "node" && e.tags && e.tags.playground);
const pg = j.elements.filter(e => e.tags && e.tags.leisure === "playground");
const rows = pg.map(e => {
  if (e.type === "node") return { t: "Punkt", a: 0, n: 0, name: e.tags.name || "" };
  const rings = e.type === "way" ? [ring(e.geometry)] : (e.members || []).filter(m => m.role !== "inner" && m.geometry).map(m => ring(m.geometry));
  const a = rings.reduce((s, r) => s + area(r), 0);
  const n = eq.filter(q => rings.some(r => inside(q.lon, q.lat, r))).length;
  const kinds = [...new Set(eq.filter(q => rings.some(r => inside(q.lon, q.lat, r))).map(q => q.tags.playground))];
  return { t: "Fläche", a: Math.round(a), n, name: e.tags.name || "", kinds };
});
console.log("Spielplätze:", rows.length, "davon Punkte:", rows.filter(r => r.t === "Punkt").length, "Geräte-Punkte im Ausschnitt:", eq.length);
const F = rows.filter(r => r.t === "Fläche");
const b = (lo, hi) => F.filter(r => r.a >= lo && r.a < hi).length;
console.log("Fläche <100:", b(0, 100), "100-300:", b(100, 300), "300-1000:", b(300, 1000), ">=1000:", b(1000, 1e9));
console.log("Geräte 0:", F.filter(r => !r.n).length, "1:", F.filter(r => r.n === 1).length, "2-3:", F.filter(r => r.n >= 2 && r.n <= 3).length, ">=4:", F.filter(r => r.n >= 4).length);
for (const r of F.sort((a, b) => a.a - b.a).filter((_, i) => i % Math.max(1, Math.floor(F.length / 25)) === 0)) console.log(String(r.a).padStart(6), "m²", String(r.n).padStart(2), "Geräte", r.name, (r.kinds || []).join(","));
