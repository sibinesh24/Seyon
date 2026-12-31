import { THREE } from './stage.js';
// The stage around the model: a stitched gold ring on the floor, drifting fibres, and threads that wind up the body while it dresses.
export class Effects {
  constructor(stage, parent) {
    this.g = new THREE.Group(); parent.add(this.g); this.start = -9;
    const gold = (o = 1) => new THREE.MeshBasicMaterial({ color: '#c99a3f', transparent: true, opacity: o, depthWrite: false, toneMapped: false });
    this.ring = new THREE.Group(); const dash = new THREE.BoxGeometry(.062, .003, .012);
    for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2, m = new THREE.Mesh(dash, gold(.95)); m.position.set(Math.cos(a) * .6, .004, Math.sin(a) * .6); m.rotation.y = -a - Math.PI / 2; this.ring.add(m); }
    for (const [r, w, o] of [[.53, .004, .7], [.7, .002, .45]]) { const m = new THREE.Mesh(new THREE.RingGeometry(r - w, r + w, 96), gold(o)); m.rotation.x = -Math.PI / 2; m.position.y = .003; this.ring.add(m); }
    this.threads = [0, Math.PI].map(phase => { const pts = Array.from({ length: 160 }, (_, i) => { const t = i / 159, a = phase + t * Math.PI * 6, r = .44 - .1 * t + .03 * Math.sin(t * 19); return new THREE.Vector3(Math.cos(a) * r, .05 + t * 1.75, Math.sin(a) * r); }); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 480, .0042, 5), gold(1)); m.visible = false; this.g.add(m); return m; });
    const n = 130, p = new Float32Array(n * 3); this.seed = Array.from({ length: n }, () => [(Math.random() - .5) * 3.6, Math.random() * 2.4, (Math.random() - .5) * 2, .02 + Math.random() * .05, Math.random() * 7]);
    const dot = document.createElement('canvas'); dot.width = dot.height = 32; const x = dot.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#fff0'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)), new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), color: '#fff3d6', size: .024, transparent: true, depthWrite: false }));
    this.dust.frustumCulled = false; this.g.add(this.ring, this.dust);
  }
  wind(delay = 0) { this.start = performance.now() / 1000 + delay; }
  step(time, scale, still) {
    this.ring.rotation.y = still ? 0 : time * .22; this.ring.scale.setScalar(Math.max(.72, scale));
    const p = this.dust.geometry.attributes.position; this.seed.forEach(([x, y, z, v, o], i) => p.setXYZ(i, x + .08 * Math.sin(time * .5 + o), (y + time * v) % 2.4, z)); p.needsUpdate = true;
    const t = (performance.now() / 1000 - this.start) / 1.9;
    for (const m of this.threads) { m.visible = !still && t > 0 && t < 1; if (!m.visible) continue; m.scale.setScalar(scale); m.rotation.y = time * 1.6; const n = m.geometry.index.count, head = Math.min(1, t * 1.6), tail = Math.max(0, t * 1.6 - .6); m.geometry.setDrawRange(Math.floor(tail * n / 30) * 30, Math.floor((head - tail) * n / 30) * 30); m.material.opacity = 1 - Math.max(0, t - .75) * 4; }
  }
}
