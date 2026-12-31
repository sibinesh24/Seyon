// Builds real heads (face, eyelids, eyes, lips, hair) from the MakeHuman CC0 base mesh and writes site/geo/head-*.js
// Needs the MakeHuman repository:  git clone --depth 1 https://github.com/makehumancommunity/makehuman
// Then:  MAKEHUMAN=<that folder>/makehuman/ node src/head.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
const { stand, proxy, base, RAW } = await import('./human.mjs');
const { abs, max, min, hypot, PI, atan2, sin, cos, sqrt } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const WHO = {
  man: { spec: { male: 1, muscle: .55, weight: .45, smile: .35 }, cut: 1.53, top: 1.7926, ring: [.057, .0565, -.0025], tall: 1, drop: .25, sink: .022 },
  woman: { spec: { male: 0, muscle: .45, weight: .45, height: .52, smile: .45 }, cut: 1.53, top: 1.7808, ring: [.046, .046, -.003], tall: 1, drop: .243, sink: .022 },
  kid: { spec: { male: 1, age: .15, muscle: .5, weight: .5, smile: .6 }, cut: 1.5125, top: 1.851, ring: [.059, .06, -.004], tall: 1.097, drop: .214, sink: .016 },
};
const target = n => fs.readFileSync(`${RAW}data/targets/${n}.target`, 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => l.trim().split(/\s+/).map(Number));
const lips = {}; for (const n of ['mouth/mouth-upperlip-volume-incr', 'mouth/mouth-lowerlip-volume-incr']) { const t = target(n), M = max(...t.map(([, ...d]) => hypot(...d))); for (const [i, ...d] of t) lips[i] = max(lips[i] || 0, hypot(...d) / M); }
const lid = {}; for (const [r, k] of [['caucasian', .6], ['asian', .15], ['african', .25]]) for (const sd of ['left', 'right']) for (const [i, ...d] of target(`expression/units/${r}/eye-${sd}-closure`)) { const o = lid[i] ??= [0, 0, 0]; d.forEach((v, a) => { o[a] += v * k / 10; }); }
const lidMax = max(...Object.values(lid).map(d => hypot(...d)));

// Catmull-Clark: every column of a vertex (position, eyelid travel, paint) is smoothed the same way
function subdivide(V, F) {
  const W = V[0].length, avg = L => { const o = new Array(W).fill(0); for (const v of L) for (let a = 0; a < W; a++) o[a] += v[a] / L.length; return o; };
  const out = [...V], fp = F.map(f => { out.push(avg(f.map(i => V[i]))); return out.length - 1; }), E = new Map(), key = (a, b) => a < b ? a + ',' + b : b + ',' + a;
  F.forEach((f, q) => f.forEach((a, i) => { const b = f[(i + 1) % f.length], k = key(a, b); (E.get(k) || E.set(k, { a, b, f: [] }).get(k)).f.push(q); }));
  const around = V.map(() => ({ f: [], e: [], rim: [] }));
  for (const e of E.values()) { const edge = e.f.length < 2; e.i = out.length; out.push(edge ? avg([V[e.a], V[e.b]]) : avg([V[e.a], V[e.b], ...e.f.map(q => out[fp[q]])])); for (const [p, o] of [[e.a, e.b], [e.b, e.a]]) { around[p].e.push(avg([V[p], V[o]])); if (edge) around[p].rim.push(V[o]); } }
  F.forEach((f, q) => f.forEach(i => around[i].f.push(out[fp[q]])));
  V.forEach((v, i) => { const { f, e, rim } = around[i], n = e.length; if (!n) return; if (rim.length) { out[i] = avg([v, v, v, v, v, v, ...rim, ...rim].slice(0, 6 + rim.length)); return; } const A = avg(f), B = avg(e); out[i] = v.map((x, a) => (A[a] + 2 * B[a] + (n - 3) * x) / n); });
  const Q = []; F.forEach((f, q) => f.forEach((a, i) => { const n = f.length; Q.push([a, E.get(key(a, f[(i + 1) % n])).i, fp[q], E.get(key(a, f[(i + n - 1) % n])).i]); }));
  return [out, Q];
}
const normals = (V, F) => { const N = V.map(() => [0, 0, 0]); for (const f of F) for (let t = 1; t < f.length - 1; t++) { const [a, b, c] = [f[0], f[t], f[t + 1]].map(i => V[i]), u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => c[k] - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of [f[0], f[t], f[t + 1]]) for (let k = 0; k < 3; k++) N[i][k] += n[k]; } return N.map(n => { const l = hypot(...n) || 1; return n.map(x => x / l); }); };
const line = (T, x) => { let i = 0; while (i < T.length - 2 && x > T[i + 1][0]) i++; const [a, p] = T[i], [b, q] = T[i + 1]; return mix(p, q, clamp((x - a) / (b - a))); };

// every vertex: position 3, normal 3, lid travel or eye-local 3, paint [lips, lashes, hair depth], part
const mesh = () => ({ V: [], I: [] });
function put(m, P, N, F, extra, paint, part) { const n = m.V.length; P.forEach((p, i) => m.V.push([p[0], p[1], p[2], ...N[i], ...extra(i), ...paint(i), part])); for (const f of F) for (let t = 1; t < f.length - 1; t++) m.I.push(f[0] + n, f[t] + n, f[t + 1] + n); }
function ball(m, c, r, part, seg = 12) { const P = [], N = [], F = []; for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg * 2; i++) { const a = j / seg * PI, b = i / seg * PI, d = [sin(a) * cos(b), cos(a), sin(a) * sin(b)]; P.push(d.map((v, k) => c[k] + v * r[k])); N.push(d); } const w = seg * 2 + 1; for (let j = 0; j < seg; j++) for (let i = 0; i < seg * 2; i++) { const a = j * w + i; F.push([a, a + 1, a + w + 1, a + w]); } put(m, P, N, F, () => [0, 0, 0], () => [0, 0, .02], part); }

fs.mkdirSync(new URL('../site/geo/', import.meta.url), { recursive: true });
for (const [name, c] of Object.entries(WHO)) {
  const b = stand(c.spec), X = b.X, body = base.F.filter(f => f.g === 'body');
  // fit the head onto the mannequin: match the crown and the base of the neck
  const crown = max(...body.flatMap(f => f.v.map(q => X[q[0]][1]))), neckY = crown - c.drop, s = (c.top - c.cut) / ((crown - neckY) * c.tall), Y = y => c.cut + (y - neckY) * s * c.tall;
  const faces = body.map(f => f.v.map(q => q[0])).filter(f => f.every(i => Y(X[i][1]) > c.cut - .022 && abs(X[i][0]) * s < .13));
  const ids = [...new Set(faces.flat())], at = new Map(ids.map((i, k) => [i, k]));
  let V = ids.map(i => [X[i][0] * s, Y(X[i][1]), X[i][2] * s, ...(lid[i] || [0, 0, 0]).map((d, a) => d * s * (a === 1 ? c.tall : 1)), ss(.2, .55, lips[i] || 0), ss(.55, .95, hypot(...(lid[i] || [0, 0, 0])) / lidMax)]), F = faces.map(f => f.map(i => at.get(i)));
  // slide front-to-back so the neck meets the mannequin's, then taper it to the same girth
  const ringOf = () => { const r = V.filter(v => abs(v[1] - c.cut) < .012); return [max(...r.map(v => abs(v[0]))), min(...r.map(v => v[2])), max(...r.map(v => v[2]))]; };
  let [rx, z0, z1] = ringOf(); const dz = c.ring[2] - (z0 + z1) / 2; V.forEach(v => { v[2] += dz; });
  const kx = c.ring[0] / rx, kz = c.ring[1] / ((z1 - z0) / 2);
  V.forEach(v => { const t = ss(c.cut, c.cut + .045, v[1]), tuck = v[1] < c.cut - .002 ? .965 : 1.004; v[0] *= mix(kx * tuck, 1, t); v[2] = c.ring[2] + (v[2] - c.ring[2]) * mix(kz * tuck, 1, t); });
  // below the joint every point lies just inside the body's neck, so no ragged rim shows
  V.forEach(v => { if (v[1] > c.cut + .006) return; const q = hypot(v[0] / c.ring[0], (v[2] - c.ring[2]) / c.ring[1]), k = q > .985 ? .985 / q : 1; v[0] *= k; v[2] = c.ring[2] + (v[2] - c.ring[2]) * k; });
  const sink = y => y - c.sink * ss(c.cut + .004, c.cut + .075, y); V.forEach(v => { v[1] = sink(v[1]); });
  [V, F] = subdivide(V, F); const N = normals(V, F);
  // eyes
  const eyes = proxy(RAW + 'data/eyes/high-poly/high-poly.mhclo', X); let E = eyes.V.map(p => [p[0] * s, sink(Y(p[1])), p[2] * s + dz]);
  const centre = side => { const L = E.filter(p => p[0] * side > 0); return [0, 1, 2].map(a => (min(...L.map(p => p[a])) + max(...L.map(p => p[a]))) / 2); }, C = [centre(1), centre(-1)], ey = C[0][1];
  const EF = eyes.F.map(f => f.v.map(q => q[0])), EN = E.map((p, i) => { const o = C[p[0] > 0 ? 0 : 1], d = p.map((v, a) => v - o[a]), l = hypot(...d) || 1; return d.map(v => v / l); });
  // hair: how far above the hairline each point sits, going round the head from the face (0) to the nape (PI)
  const u = s, zc = (min(...V.filter(v => abs(v[1] - ey) < .01).map(v => v[2])) + max(...V.filter(v => abs(v[1] - ey) < .01 && abs(v[0]) < .02).map(v => v[2]))) / 2;
  const H = { man: [[0, .056], [.55, .058], [.95, .036], [1.2, .012], [1.35, .03], [1.75, .03], [2.05, -.012], [2.5, -.04], [PI, -.046]], woman: [[0, .056], [.6, .048], [1.05, .026], [1.35, .02], [1.75, .018], [2.1, -.035], [2.6, -.058], [PI, -.062]], kid: [[0, .04], [.55, .045], [.95, .032], [1.2, .016], [1.4, .028], [1.75, .028], [2.05, -.015], [2.5, -.042], [PI, -.048]] }[name];
  const depth = p => p[1] - ey - line(H, abs(atan2(p[0], p[2] - zc))) * u * c.tall;
  const thick = p => { const front = ss(-.02, .07, p[2] - zc), high = ss(ey + .055 * u, ey + .1 * u, p[1]); return name === 'man' ? .006 + .02 * high * (.45 + .55 * front) : name === 'kid' ? .011 + .01 * high : .0075 + .004 * high; };
  const m = mesh();
  put(m, V, N, F, i => V[i].slice(3, 6), i => [V[i][6], V[i][7], depth(V[i])], 0);
  put(m, E, EN, EF, i => { const o = C[E[i][0] > 0 ? 0 : 1]; return E[i].map((v, a) => (v - o[a]) / s); }, () => [0, 0, -1], 1);
  const HF = F.filter(f => f.some(i => depth(V[i]) > -.006)), hid = [...new Set(HF.flat())], hat = new Map(hid.map((i, k) => [i, k]));
  const HV = hid.map(i => { const p = V[i], d = depth(p), t = .0012 + thick(p) * ss(0, .028, d), side = name === 'man' ? 1 - .5 * (1 - ss(ey + .02, ey + .07, p[1])) : 1; return [0, 1, 2].map(a => p[a] + N[i][a] * t * side); });
  const HQ = HF.map(f => f.map(i => hat.get(i))); put(m, HV, normals(HV, HQ), HQ, () => [0, 0, 0], i => [0, 0, depth(V[hid[i]])], 2);
  if (name === 'woman') { // a low bun, a string of jasmine round it, small gold studs
    const back = min(...V.filter(v => abs(v[1] - (ey - .02)) < .01 && abs(v[0]) < .02).map(v => v[2])), bun = [0, ey - .03, back - .022]; ball(m, bun, [.052, .047, .038], 2, 24);
    for (let k = 0; k < 46; k++) { const a = -.35 + k / 45 * (PI + .7), j = sin(k * 7.3); ball(m, [cos(a) * .054, bun[1] + sin(a) * .05 + .004 * j, bun[2] - .006 + .004 * cos(k * 3.1)], [.0068, .0068, .0068], 3, 4); }
  }
  if (name === 'woman') { const near = V.filter(v => abs(v[1] - (ey - .025 * u)) < .03 * u && abs(v[2] - zc) < .03), wide = max(...near.map(v => abs(v[0]))), lobe = near.filter(v => abs(v[0]) > wide - .012).reduce((a, v) => v[1] < a[1] ? v : a, [0, 9, 0]); for (const k of [1, -1]) ball(m, [k * (abs(lobe[0]) + .001), lobe[1] + .002, lobe[2] + .002], [.0046, .0046, .0046], 4, 6); }
  const nv = m.V.length, data = new Int16Array(nv * 13); m.V.forEach((v, i) => v.forEach((x, a) => { data[i * 13 + a] = Math.round(clamp(x, -3.2, 3.2) * (a === 12 ? 1 : 10000)); }));
  const zip = a => zlib.deflateRawSync(Buffer.from(a.buffer), { level: 9 }).toString('base64'), meta = { v: nv, stride: 13, cut: c.cut, brow: [abs(C[0][0]), ey, C[0][2], s], y: [c.cut, c.top] };
  if (nv > 65535) throw Error('too many vertices');
  const js = `SEYON_HEAD(${JSON.stringify('head-' + name)},${JSON.stringify(meta)},"${zip(data)}","${zip(new Uint16Array(m.I))}")`;
  fs.writeFileSync(new URL(`../site/geo/head-${name}.js`, import.meta.url), js); console.log(name, nv, 'verts', (js.length / 1024 | 0) + ' KB', 'scale', s.toFixed(3), 'eye y', ey.toFixed(3));
}
