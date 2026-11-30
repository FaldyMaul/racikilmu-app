/*
 * RacikIlmu worked-example scene kit ("Claude motion"): browser runtime.
 * A small isometric 3D world of flat-shaded props (three.js r128, global THREE), motions computed from time t only
 * (no timers, no Math.random: seeded), HTML labels pinned to props by projecting their 3D anchors every frame.
 * Catalogue and checks: shared/casekit.ts. Patterns: projects/module-1x/design_principle/AGENT_GUIDE_MOTION_VIDEO_BUILDER.md.
 *
 *   const kit = CaseKit.mount({ canvas, layer, svg, rect, scene, dur, t0, pal });   kit.render(t)
 */
(function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b == null ? 1 : b, Math.max(a == null ? 0 : a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const prog = (t, a, b) => clamp((t - a) / Math.max(1e-6, b - a));
  const eOut = (k) => 1 - Math.pow(1 - clamp(k), 3);
  const eIO = (k) => { k = clamp(k); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
  function spring(sec) { if (sec <= 0) return 0; const w0 = Math.sqrt(130), z = 15 / (2 * Math.sqrt(130)), wd = w0 * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w0 * sec) * (Math.cos(wd * sec) + (z * w0 / wd) * Math.sin(wd * sec)); }
  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const hex = (c) => (typeof c === 'number' ? c : parseInt(String(c).replace('#', ''), 16));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const fmtNum = (v) => { const a = Math.abs(v); const d = Number.isInteger(v) || a >= 100 ? 0 : a < 10 ? 2 : 1; return (v < 0 ? '−' : '') + a.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d }); };

  function mount(o) {
    const { canvas, layer, svg, scene } = o;
    const D = Math.max(1, o.dur || 10); const T0 = o.t0 || 0;
    const P = Object.assign({ navy: '#122359', coral: '#F68D55', good: '#10B981', bad: '#EF4444', amber: '#D97706', slate: '#3D6298', violet: '#7C3AED', sand: '#E8DED6', ice: '#E9ECF4', white: '#FFFFFF', muted: '#BEC8DA', gold: '#FBBF24', green: '#34D399', skin: '#F6D7B8' }, o.pal || {});
    const C = {}; for (const k in P) C[k] = hex(P[k]);
    const TONE = { navy: C.navy, coral: C.coral, good: C.good, bad: C.bad, amber: C.amber, slate: C.slate, violet: C.violet, sand: C.sand };
    const tc = (t, d) => TONE[t] != null ? TONE[t] : d;
    /** scene time: action shares 0..1 map onto [T0, D] */
    const at = (share) => T0 + clamp(share) * (D - T0);
    let gl = false; try { gl = !!window.THREE && !!(canvas.getContext('webgl') || canvas.getContext('experimental-webgl')); } catch (e) { gl = false; }
    if (!gl) { return { render() {}, ok: false }; }

    const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    R.setPixelRatio(1); R.setSize(canvas.width, canvas.height, false); R.setClearColor(0x000000, 0);
    const S = new THREE.Scene();
    S.add(new THREE.AmbientLight(0xffffff, 0.8)); const sun = new THREE.DirectionalLight(0xffffff, 0.55); sun.position.set(-6, 12, 9); S.add(sun);
    const cam = new THREE.OrthographicCamera(-10, 10, 6, -6, 0.1, 400);
    const BOX = new THREE.BoxGeometry(1, 1, 1); const EDGE = new THREE.EdgesGeometry(BOX);
    const mats = [];
    const mat = (c, op) => { const m = new THREE.MeshLambertMaterial({ color: c, transparent: true, opacity: op == null ? 1 : op }); m.userData.base = op == null ? 1 : op; mats.push(m); return m; };
    const lmat = (c, op) => { const m = new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: op }); m.userData.base = op; return m; };
    /** box with its bottom at y0 */
    function B(g, c, w, h, d, x, y0, z, op, edge) {
      const m = new THREE.Mesh(BOX, mat(c, op)); m.scale.set(w, h, d); m.position.set(x, y0 + h / 2, z); g.add(m);
      if (edge !== false) { const l = new THREE.LineSegments(EDGE, lmat(edge === 'light' ? 0xffffff : C.navy, edge === 'light' ? 0.55 : 0.28)); m.add(l); }
      return m;
    }
    function CY(g, c, rt, rb, h, x, y0, z, seg, op) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 20), mat(c, op)); m.position.set(x, y0 + h / 2, z); g.add(m); return m; }
    function SP(g, c, r, x, y, z, op) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat(c, op)); m.position.set(x, y, z); g.add(m); return m; }
    function TO(g, c, R0, r, x, y, z, op) { const m = new THREE.Mesh(new THREE.TorusGeometry(R0, r, 8, 32), mat(c, op)); m.position.set(x, y, z); g.add(m); return m; }
    const flatDisc = (m) => { m.rotation.x = Math.PI / 2; return m; };
    const upright = (m) => { m.rotation.x = Math.PI / 2; return m; };

    /* ------------------------------- props ------------------------------- */
    const PEOPLE = [C.navy, C.coral, C.slate, C.good, C.violet, C.amber];
    const idle = [];
    function person(g, color, x, z, s, still) {
      s = s || 1; const p = new THREE.Group(); p.position.set(x || 0, 0, z || 0); p.scale.setScalar(s); g.add(p); if (!still) idle.push({ p, ph: idle.length * 1.7 });
      CY(p, color, 0.15, 0.23, 0.6, 0, 0, 0, 16); SP(p, C.skin, 0.165, 0, 0.78, 0); return p;
    }
    /** stack helpers: items shown = round(max * level) */
    function stackOf(items) { return (lv) => { const n = Math.round(items.length * clamp(lv)); items.forEach((m, i) => { m.visible = i < n; }); }; }
    const BUILD = {
      person(g, p) { person(g, tc(p.tone, C.navy)); return { w: 0.6, d: 0.6, h: 1.0 }; },
      crowd(g, p) {
        const n = clamp(Math.round(p.count || 5), 2, 8); const r = rng(n * 7 + 3);
        for (let i = 0; i < n; i++) { const col = i % 4, row = Math.floor(i / 4); person(g, PEOPLE[(i + (p.tone === 'bad' ? 3 : 0)) % PEOPLE.length], (col - (Math.min(n, 4) - 1) / 2) * 0.5 + (r() - 0.5) * 0.12, row * 0.55 - 0.25 + (r() - 0.5) * 0.12, 0.92); }
        return { w: Math.min(n, 4) * 0.5 + 0.3, d: n > 4 ? 1.2 : 0.7, h: 1.0 };
      },
      counter(g) {
        B(g, C.white, 1.6, 0.56, 0.7, 0, 0, 0); B(g, C.navy, 1.68, 0.07, 0.78, 0, 0.56, 0);
        B(g, C.slate, 0.36, 0.2, 0.3, 0.45, 0.63, -0.05); B(g, C.ice, 0.32, 0.24, 0.04, 0.45, 0.83, -0.16, 1, false); B(g, C.coral, 0.3, 0.05, 0.12, -0.4, 0.63, 0.12);
        return { w: 1.7, d: 0.8, h: 1.1, light: [0.45, 1.15, -0.1] };
      },
      stall(g) {
        B(g, C.sand, 1.6, 0.52, 0.8, 0, 0, 0); for (const sx of [-0.76, 0.76]) for (const sz of [-0.36, 0.36]) B(g, C.navy, 0.06, 1.35, 0.06, sx, 0.52, sz, 1, false);
        for (let i = 0; i < 6; i++) B(g, i % 2 ? C.white : C.coral, 1.74 / 6, 0.07, 1.0, -0.87 + (i + 0.5) * (1.74 / 6), 1.86, 0, 1, false);
        B(g, C.amber, 0.22, 0.18, 0.22, -0.45, 0.52, 0.15); B(g, C.good, 0.22, 0.24, 0.22, 0, 0.52, 0.15); B(g, C.coral, 0.22, 0.14, 0.22, 0.45, 0.52, 0.15);
        return { w: 1.75, d: 1.0, h: 1.95 };
      },
      shop(g) {
        B(g, C.white, 2.2, 1.5, 1.6, 0, 0, 0); B(g, C.slate, 2.3, 0.1, 1.7, 0, 1.5, 0);
        const aw = B(g, C.coral, 2.3, 0.1, 0.55, 0, 1.15, 0.98); aw.rotation.x = 0.35;
        B(g, C.navy, 0.5, 0.92, 0.04, -0.6, 0, 0.81); B(g, C.ice, 0.95, 0.6, 0.04, 0.45, 0.32, 0.81); B(g, C.navy, 1.4, 0.32, 0.06, 0, 1.62, 0.84);
        return { w: 2.3, d: 1.8, h: 2.0, light: [0.95, 1.85, 0.86] };
      },
      office(g) {
        B(g, C.ice, 1.4, 3.0, 1.4, 0, 0, 0); for (let i = 0; i < 5; i++) B(g, C.slate, 1.43, 0.07, 1.43, 0, 0.5 + i * 0.52, 0, 0.75, false);
        B(g, C.navy, 1.48, 0.12, 1.48, 0, 3.0, 0); B(g, C.navy, 0.42, 0.62, 0.04, 0, 0, 0.71);
        return { w: 1.5, d: 1.5, h: 3.15, light: [0, 3.25, 0] };
      },
      factory(g) {
        B(g, C.sand, 2.4, 1.2, 1.6, 0, 0, 0);
        for (const x of [-0.8, 0, 0.8]) { const r = B(g, C.slate, 0.86, 0.08, 1.62, x, 1.32, 0); r.rotation.z = -0.45; }
        CY(g, C.navy, 0.14, 0.18, 1.3, 0.9, 1.1, -0.45); B(g, C.slate, 0.6, 0.72, 0.04, -0.6, 0, 0.81); B(g, C.amber, 0.5, 0.24, 0.04, 0.45, 0.55, 0.81, 1, false);
        return { w: 2.5, d: 1.7, h: 2.4, light: [0.9, 2.55, -0.45] };
      },
      warehouse(g) {
        B(g, C.sand, 2.8, 1.3, 1.9, 0, 0, 0); B(g, C.navy, 2.9, 0.14, 2.0, 0, 1.3, 0); B(g, C.slate, 1.1, 0.95, 0.04, 0, 0, 0.96);
        for (let i = 1; i < 5; i++) B(g, C.white, 1.08, 0.03, 0.02, 0, i * 0.19, 0.985, 0.7, false);
        return { w: 2.9, d: 2.0, h: 1.45, light: [1.2, 1.6, 0.95] };
      },
      house(g) {
        B(g, C.white, 1.3, 0.9, 1.1, 0, 0, 0); const roof = CY(g, C.coral, 0, 1.0, 0.62, 0, 0.9, 0, 4); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.82);
        B(g, C.navy, 0.3, 0.5, 0.04, -0.25, 0, 0.56); B(g, C.ice, 0.32, 0.26, 0.04, 0.3, 0.42, 0.56);
        return { w: 1.4, d: 1.2, h: 1.55 };
      },
      bank(g) {
        B(g, C.ice, 2.1, 0.16, 1.4, 0, 0, 0); B(g, C.white, 1.8, 1.0, 0.8, 0, 0.16, -0.25);
        for (let i = 0; i < 4; i++) CY(g, C.white, 0.09, 0.09, 1.0, -0.72 + i * 0.48, 0.16, 0.42, 14);
        B(g, C.navy, 2.15, 0.2, 1.42, 0, 1.16, 0); B(g, C.navy, 1.6, 0.16, 1.1, 0, 1.36, 0);
        return { w: 2.15, d: 1.45, h: 1.55, light: [0, 1.7, 0.3] };
      },
      cafe(g) {
        CY(g, C.slate, 0.05, 0.05, 0.6, 0, 0, 0); CY(g, C.white, 0.48, 0.48, 0.06, 0, 0.6, 0, 24);
        B(g, C.navy, 0.34, 0.42, 0.34, -0.72, 0, 0); B(g, C.navy, 0.34, 0.42, 0.34, 0.72, 0, 0);
        CY(g, C.navy, 0.03, 0.03, 1.55, 0, 0, 0, 8); const um = CY(g, C.coral, 0, 0.85, 0.32, 0, 1.45, 0, 10);
        CY(g, C.white, 0.08, 0.06, 0.14, 0.15, 0.66, 0.1, 12); void um;
        return { w: 1.8, d: 1.0, h: 1.8 };
      },
      truck(g, p) {
        B(g, C.slate, 2.2, 0.24, 0.9, 0, 0.16, 0); B(g, C.navy, 0.62, 0.66, 0.86, 0.84, 0.4, 0); B(g, C.ice, 0.04, 0.3, 0.72, 1.16, 0.66, 0, 1, false);
        B(g, tc(p.tone, C.coral), 1.5, 0.95, 0.9, -0.32, 0.4, 0);
        for (const wx of [-0.72, 0.72]) for (const wz of [-0.46, 0.46]) { const w = CY(g, 0x1f2937, 0.18, 0.18, 0.12, wx, 0.0, wz, 16); w.rotation.x = Math.PI / 2; w.position.y = 0.18; }
        return { w: 2.35, d: 1.0, h: 1.4 };
      },
      motorbike(g, p) {
        for (const wx of [-0.38, 0.38]) { const w = TO(g, 0x1f2937, 0.17, 0.05, wx, 0.2, 0); void w; }
        B(g, tc(p.tone, C.navy), 0.8, 0.18, 0.22, 0, 0.3, 0); B(g, C.slate, 0.08, 0.36, 0.08, 0.35, 0.4, 0, 1, false);
        const r = person(g, C.good, -0.02, 0, 0.72); r.position.y = 0.42; B(g, C.coral, 0.36, 0.3, 0.36, -0.36, 0.5, 0);
        return { w: 1.1, d: 0.5, h: 1.35 };
      },
      cart(g) {
        B(g, C.ice, 0.72, 0.42, 0.5, 0, 0.18, 0, 0.6); B(g, C.navy, 0.06, 0.42, 0.5, 0.38, 0.5, 0, 1, false);
        for (const wx of [-0.28, 0.28]) for (const wz of [-0.2, 0.2]) SP(g, C.navy, 0.06, wx, 0.07, wz);
        B(g, C.coral, 0.2, 0.2, 0.2, -0.12, 0.3, 0); B(g, C.good, 0.18, 0.24, 0.18, 0.14, 0.3, 0.05);
        return { w: 0.85, d: 0.55, h: 0.95 };
      },
      boxes(g, p) {
        const n = clamp(Math.round(p.count || 6), 1, 12); const items = [];
        for (let i = 0; i < 12 && i < Math.max(n, 1); i++) { const layer = Math.floor(i / 4), k = i % 4; const bx = B(g, C.sand, 0.42, 0.4, 0.42, (k % 2 - 0.5) * 0.46, layer * 0.41, (Math.floor(k / 2) - 0.5) * 0.46); B(bx, C.amber, 1.02, 0.12, 0.25, 0, 0.44, 0, 1, false); items.push(bx); }
        return { w: 1.0, d: 1.0, h: Math.ceil(n / 4) * 0.41 + 0.1, fill: stackOf(items), level: 1 };
      },
      shelf(g) {
        for (const sx of [-0.78, 0.78]) for (const sz of [-0.24, 0.24]) B(g, C.navy, 0.06, 1.75, 0.06, sx, 0, sz, 1, false);
        const cols = [C.coral, C.good, C.amber, C.slate, C.violet]; const r = rng(11);
        for (let k = 0; k < 3; k++) { B(g, C.white, 1.62, 0.06, 0.52, 0, 0.12 + k * 0.58, 0); for (let i = 0; i < 5; i++) B(g, cols[(i + k) % 5], 0.2, 0.2 + r() * 0.16, 0.22, -0.62 + i * 0.31, 0.18 + k * 0.58, 0, 1, false); }
        return { w: 1.7, d: 0.6, h: 1.8 };
      },
      conveyor(g) {
        B(g, C.slate, 3.0, 0.12, 0.62, 0, 0.55, 0); for (const sx of [-1.35, 1.35]) for (const sz of [-0.24, 0.24]) B(g, C.navy, 0.08, 0.55, 0.08, sx, 0, sz, 1, false);
        const items = []; for (let i = 0; i < 4; i++) items.push(B(g, [C.coral, C.sand, C.good, C.amber][i], 0.32, 0.26, 0.32, 0, 0.67, 0));
        return { w: 3.0, d: 0.7, h: 0.95, tick: (t) => items.forEach((m, i) => { m.position.x = (((t * 0.32 + i / 4) % 1) * 2.6) - 1.3; }) };
      },
      machine(g) {
        B(g, C.white, 1.0, 1.1, 0.9, 0, 0, 0); const door = TO(g, C.slate, 0.28, 0.05, 0, 0.52, 0.46); void door;
        const gls = CY(g, C.ice, 0.26, 0.26, 0.02, 0, 0.52, 0.46, 24, 0.8); gls.rotation.x = Math.PI / 2; gls.position.y = 0.52; B(g, C.navy, 0.9, 0.12, 0.04, 0, 0.93, 0.46, 1, false);
        return { w: 1.0, d: 0.95, h: 1.15, light: [0.36, 1.2, 0.3] };
      },
      oven(g) {
        B(g, C.slate, 1.0, 0.9, 0.8, 0, 0, 0); B(g, 0xFDBA74, 0.62, 0.32, 0.02, 0, 0.3, 0.41, 1, false); B(g, C.navy, 0.62, 0.05, 0.06, 0, 0.7, 0.44, 1, false); B(g, C.navy, 1.04, 0.07, 0.84, 0, 0.9, 0);
        return { w: 1.0, d: 0.85, h: 1.0, light: [0.38, 1.1, 0.2] };
      },
      jars(g, p) {
        const n = clamp(Math.round(p.count || 4), 1, 8); const items = [];
        for (let i = 0; i < n; i++) { const jg = new THREE.Group(); jg.position.set((i % 4 - (Math.min(n, 4) - 1) / 2) * 0.46, 0, Math.floor(i / 4) * 0.46 - (n > 4 ? 0.23 : 0)); g.add(jg); CY(jg, 0xFDE68A, 0.17, 0.17, 0.42, 0, 0, 0, 18, 0.95); CY(jg, C.coral, 0.19, 0.19, 0.08, 0, 0.42, 0, 18); items.push(jg); }
        return { w: Math.min(n, 4) * 0.46 + 0.1, d: n > 4 ? 0.95 : 0.5, h: 0.55, fill: stackOf(items), level: 1 };
      },
      cups(g, p) {
        const n = clamp(Math.round(p.count || 4), 1, 8); const items = [];
        for (let i = 0; i < n; i++) { const cg = new THREE.Group(); cg.position.set((i % 4 - (Math.min(n, 4) - 1) / 2) * 0.36, 0, Math.floor(i / 4) * 0.36 - (n > 4 ? 0.18 : 0)); g.add(cg); CY(cg, C.white, 0.13, 0.1, 0.28, 0, 0, 0, 16); CY(cg, 0x7C4A2D, 0.12, 0.12, 0.02, 0, 0.27, 0, 16); items.push(cg); }
        return { w: Math.min(n, 4) * 0.36 + 0.1, d: n > 4 ? 0.75 : 0.35, h: 0.35, fill: stackOf(items), level: 1 };
      },
      coins(g, p) {
        const n = clamp(Math.round(p.count || 10), 2, 14); const items = [];
        for (let i = 0; i < n; i++) items.push(CY(g, C.gold, 0.3, 0.3, 0.075, (i >= 7 ? 0.36 : -0.0) - (n > 7 ? 0.18 : 0), (i % 7) * 0.082, 0, 24));
        items.forEach((m) => { const l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), lmat(0xB45309, 0.5)); m.add(l); });
        return { w: n > 7 ? 1.0 : 0.65, d: 0.65, h: Math.min(n, 7) * 0.082 + 0.1, fill: stackOf(items), level: 1 };
      },
      cash(g, p) {
        const n = clamp(Math.round(p.count || 8), 2, 14); const items = [];
        for (let i = 0; i < n; i++) { const m = B(g, C.green, 0.74, 0.07, 0.38, (i >= 7 ? 0.42 : 0) - (n > 7 ? 0.21 : 0), (i % 7) * 0.075, 0, 1, 'light'); B(m, C.white, 0.16, 1.02, 1.02, 0, -0.51, 0, 0.9, false); items.push(m); }
        return { w: n > 7 ? 1.2 : 0.8, d: 0.45, h: Math.min(n, 7) * 0.075 + 0.1, fill: stackOf(items), level: 1 };
      },
      safe(g) {
        B(g, C.slate, 1.0, 1.0, 0.9, 0, 0, 0); B(g, C.navy, 0.82, 0.82, 0.04, 0, 0.09, 0.46);
        const dial = CY(g, C.ice, 0.14, 0.14, 0.05, 0.12, 0.45, 0.49, 20); dial.rotation.x = Math.PI / 2; dial.position.y = 0.5; B(g, C.gold, 0.06, 0.26, 0.05, -0.22, 0.36, 0.5, 1, false);
        return { w: 1.0, d: 0.95, h: 1.05 };
      },
      phone(g) {
        B(g, C.slate, 0.42, 0.06, 0.3, 0, 0, 0, 1, false); const ph = new THREE.Group(); ph.position.set(0, 0.06, 0); ph.rotation.x = -0.12; g.add(ph);
        B(ph, C.navy, 0.5, 1.0, 0.08, 0, 0, 0); B(ph, 0x38BDF8, 0.42, 0.84, 0.01, 0, 0.08, 0.045, 1, false); B(ph, C.white, 0.3, 0.06, 0.01, 0, 0.7, 0.05, 1, false); B(ph, C.coral, 0.3, 0.12, 0.01, 0, 0.3, 0.05, 1, false);
        return { w: 0.55, d: 0.35, h: 1.1 };
      },
      laptop(g) {
        B(g, C.slate, 0.95, 0.05, 0.62, 0, 0, 0); const sc = new THREE.Group(); sc.position.set(0, 0.05, -0.3); sc.rotation.x = -0.22; g.add(sc);
        B(sc, C.navy, 0.95, 0.6, 0.04, 0, 0, 0); B(sc, 0x38BDF8, 0.85, 0.5, 0.01, 0, 0.05, 0.025, 1, false);
        return { w: 0.95, d: 0.65, h: 0.65 };
      },
      screen(g) {
        B(g, C.slate, 0.5, 0.04, 0.3, 0, 0, 0, 1, false); B(g, C.slate, 0.09, 0.5, 0.09, 0, 0.04, 0, 1, false); B(g, C.navy, 1.35, 0.82, 0.08, 0, 0.5, 0);
        B(g, C.white, 1.22, 0.7, 0.01, 0, 0.56, 0.045, 1, false);
        const bars = [C.slate, C.amber, C.coral].map((c, i) => { const b = B(g, c, 0.24, 0.5, 0.02, -0.36 + i * 0.36, 0.6, 0.055, 1, false); b.userData.full = 0.25 + i * 0.17; return b; });
        return { w: 1.35, d: 0.35, h: 1.35, light: [0.58, 1.38, 0], fill: (lv) => bars.forEach((b) => { const h = Math.max(0.02, b.userData.full * clamp(lv)); b.scale.y = h; b.position.y = 0.6 + h / 2; }), level: 1 };
      },
      server(g, p) {
        const n = clamp(Math.round(p.count || 3), 1, 4); const lights = [];
        for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.86; B(g, C.navy, 0.7, 1.6, 0.7, x, 0, 0); for (let k = 0; k < 3; k++) B(g, 0x93A9C9, 0.5, 0.05, 0.02, x, 0.5 + k * 0.32, 0.36, 1, false); lights.push(SP(g, C.good, 0.07, x + 0.2, 1.42, 0.36)); }
        return { w: n * 0.86, d: 0.75, h: 1.65, lights };
      },
      documents(g, p) {
        const n = clamp(Math.round(p.count || 2), 1, 4); const r = rng(5);
        for (let s = 0; s < n; s++) for (let i = 0; i < 4; i++) { const m = B(g, C.white, 0.6, 0.04, 0.8, (s - (n - 1) / 2) * 0.75, i * 0.045, 0); m.rotation.y = (r() - 0.5) * 0.25; if (i === 3) for (let k = 0; k < 3; k++) B(g, C.muted, 0.4, 0.01, 0.04, (s - (n - 1) / 2) * 0.75, 0.2, -0.2 + k * 0.16, 1, false); }
        return { w: n * 0.75, d: 0.85, h: 0.25 };
      },
      calendar(g) {
        B(g, C.slate, 0.1, 0.4, 0.1, 0, 0, 0, 1, false); B(g, C.white, 1.0, 1.0, 0.06, 0, 0.4, 0); B(g, C.coral, 1.0, 0.2, 0.07, 0, 1.2, 0);
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) B(g, (r === 1 && c === 2) ? C.coral : C.ice, 0.18, 0.18, 0.01, -0.33 + c * 0.22, 0.52 + r * 0.22, 0.035, 1, false);
        return { w: 1.0, d: 0.3, h: 1.45 };
      },
      clock(g) {
        B(g, C.slate, 0.1, 0.55, 0.1, 0, 0, 0, 1, false); const f = CY(g, C.white, 0.55, 0.55, 0.08, 0, 0, 0, 32); f.rotation.x = Math.PI / 2; f.position.set(0, 1.08, 0);
        TO(g, C.navy, 0.55, 0.05, 0, 1.08, 0.02);
        const hand = (len, w) => { const h = new THREE.Group(); h.position.set(0, 1.08, 0.06); g.add(h); B(h, C.coral, w, len, 0.02, 0, 0, 0, 1, false); return h; };
        const mn = hand(0.42, 0.05), hr = hand(0.28, 0.07); hr.children[0].material.color.setHex(C.navy);
        return { w: 1.2, d: 0.3, h: 1.68, tick: (t) => { mn.rotation.z = -t * 1.4; hr.rotation.z = -t * 0.12; } };
      },
      gate(g) {
        B(g, C.sand, 2.0, 0.08, 1.0, 0, 0, 0); for (const x of [-0.78, 0.78]) B(g, C.coral, 0.26, 2.2, 0.42, x, 0.08, 0);
        B(g, C.coral, 1.82, 0.3, 0.48, 0, 2.28, 0); B(g, C.white, 1.0, 0.42, 0.05, 0, 1.7, 0.24);
        return { w: 2.0, d: 1.0, h: 2.6, light: [0, 2.75, 0] };
      },
      funnel(g) {
        for (let i = 0; i < 3; i++) { const a = i * 2.1; B(g, C.slate, 0.05, 0.75, 0.05, Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35, 1, false); }
        CY(g, C.slate, 0.1, 0.1, 0.25, 0, 0.55, 0, 12); CY(g, 0xC7D2FE, 0.72, 0.12, 0.85, 0, 0.8, 0, 16, 0.88);
        return { w: 1.45, d: 1.45, h: 1.7 };
      },
      tank(g, p) {
        B(g, C.slate, 1.2, 0.12, 1.2, 0, 0, 0); const fill = CY(g, tc(p.tone, C.good), 0.48, 0.48, 1, 0, 0.12, 0, 28, 0.95);
        CY(g, C.ice, 0.55, 0.55, 1.6, 0, 0.12, 0, 28, 0.32); TO(g, C.navy, 0.55, 0.03, 0, 1.72, 0).rotation.x = Math.PI / 2;
        return { w: 1.2, d: 1.2, h: 1.8, fill: (lv) => { const h = Math.max(0.02, 1.52 * clamp(lv)); fill.scale.y = h; fill.position.y = 0.12 + h / 2; }, level: 0.7 };
      },
      scale(g) {
        B(g, C.slate, 0.7, 0.12, 0.5, 0, 0, 0); B(g, C.navy, 0.12, 1.25, 0.12, 0, 0.12, 0, 1, false);
        const beam = new THREE.Group(); beam.position.set(0, 1.4, 0); g.add(beam); B(beam, C.navy, 1.9, 0.08, 0.1, 0, -0.04, 0);
        const pans = [-0.88, 0.88].map((x, i) => { const pg = new THREE.Group(); pg.position.set(x, 0, 0); beam.add(pg); B(pg, C.muted, 0.02, 0.42, 0.02, 0, -0.42, 0, 1, false); CY(pg, i ? C.amber : C.coral, 0.34, 0.3, 0.06, 0, -0.48, 0, 24); return pg; });
        return { w: 2.2, d: 0.8, h: 1.55, tip: (a) => { beam.rotation.z = a; pans.forEach((p) => { p.rotation.z = -a; }); } };
      },
      target(g) {
        B(g, C.slate, 0.1, 0.5, 0.1, 0, 0, 0, 1, false);
        [[0.7, C.white], [0.55, C.navy], [0.38, C.white], [0.2, C.coral]].forEach(([r, c], i) => { const d = CY(g, c, r, r, 0.04, 0, 0, i * 0.012, 32); d.rotation.x = Math.PI / 2; d.position.set(0, 1.18, 0.02 + i * 0.015); });
        return { w: 1.45, d: 0.3, h: 1.9 };
      },
      chart(g, p) {
        B(g, C.white, 1.9, 0.08, 1.0, 0, 0, 0); const n = clamp(Math.round(p.count || 4), 2, 6);
        const bars = []; for (let i = 0; i < n; i++) { const b = B(g, i === n - 1 ? tc(p.tone, C.coral) : C.navy, 0.26, 1, 0.26, (i - (n - 1) / 2) * 0.34, 0.08, 0); b.userData.full = 0.45 + (i * 1.3) / (n - 1); bars.push(b); }
        return { w: 1.9, d: 1.0, h: 1.9, fill: (lv) => bars.forEach((b) => { const h = Math.max(0.02, b.userData.full * clamp(lv)); b.scale.y = h; b.position.y = 0.08 + h / 2; }), level: 1 };
      },
      sign(g) { B(g, C.slate, 0.08, 1.25, 0.08, 0, 0, 0, 1, false); B(g, C.white, 0.95, 0.52, 0.06, 0, 0.95, 0); B(g, C.coral, 0.95, 0.1, 0.07, 0, 1.37, 0, 1, false); return { w: 0.95, d: 0.3, h: 1.5 }; },
      lock(g) { B(g, C.amber, 0.66, 0.52, 0.3, 0, 0, 0); const s = TO(g, C.slate, 0.21, 0.06, 0, 0.55, 0); void s; CY(g, C.navy, 0.06, 0.06, 0.05, 0, 0.22, 0.15, 12).rotation.x = Math.PI / 2; return { w: 0.7, d: 0.35, h: 0.85 }; },
      magnifier(g) {
        B(g, C.slate, 0.4, 0.06, 0.3, 0.3, 0, 0, 1, false); const h = B(g, C.navy, 0.1, 0.62, 0.1, 0.28, 0.06, 0, 1, false); h.rotation.z = 0.6;
        TO(g, C.navy, 0.36, 0.06, -0.05, 1.0, 0); const gl = CY(g, C.ice, 0.33, 0.33, 0.02, -0.05, 0, 0, 24, 0.55); gl.rotation.x = Math.PI / 2; gl.position.y = 1.0;
        return { w: 1.0, d: 0.3, h: 1.45 };
      },
      lightbulb(g) { B(g, C.sand, 0.5, 0.3, 0.5, 0, 0, 0); CY(g, C.slate, 0.14, 0.14, 0.24, 0, 0.3, 0, 16); SP(g, 0xFDE68A, 0.32, 0, 0.82, 0); return { w: 0.65, d: 0.55, h: 1.15 }; },
      trophy(g) { B(g, C.navy, 0.5, 0.2, 0.5, 0, 0, 0); CY(g, C.gold, 0.06, 0.06, 0.3, 0, 0.2, 0, 12); CY(g, C.gold, 0.32, 0.15, 0.45, 0, 0.5, 0, 24); return { w: 0.75, d: 0.6, h: 1.0 }; },
      tree(g) { CY(g, 0xA16207, 0.08, 0.1, 0.55, 0, 0, 0, 10); SP(g, 0x6EE7B7, 0.42, 0, 0.9, 0); SP(g, 0x34D399, 0.3, 0.18, 1.18, 0.05); return { w: 0.9, d: 0.9, h: 1.45 }; },
    };

    /* ------------------------------- layout ------------------------------- */
    const props = []; const byId = {};
    const ROWZ = { back: -1.6, mid: 0, front: 1.6 };
    // rows are staggered sideways so the world is wide, like the 16:9 frame it fills
    const ROWX = { back: 0.7, mid: 0, front: -0.7 };
    for (const sp of scene.props || []) {
      const build = BUILD[sp.kind]; if (!build) continue;
      const g = new THREE.Group(); const inner = new THREE.Group(); g.add(inner);
      const info = build(inner, sp) || {};
      const pr = Object.assign({ id: sp.id, spec: sp, g, inner, w: 1, d: 1, h: 1 }, info);
      pr.baseX = 0; pr.baseZ = 0; props.push(pr); byId[sp.id] = pr; S.add(g);
      // status rings (alert/ok) and lights
      pr.ring = flatDisc(TO(g, C.bad, Math.max(pr.w, pr.d) * 0.62, 0.05, 0, 0.04, 0, 0.0)); pr.ring.visible = false;
      if (pr.light) pr.lights = [SP(inner, C.muted, 0.08, pr.light[0], pr.light[1], pr.light[2])];
    }
    // one left-to-right sequence in the order given (the story reads left to right, nothing hides behind anything);
    // the row only moves a prop back or forward. "near" props stand beside their anchor.
    // u = along the camera's horizontal (the sequence runs straight across the wide frame), v = along the view (depth)
    const ua = 34 * Math.PI / 180; const ux = Math.cos(ua), uz = -Math.sin(ua), vx = Math.sin(ua), vz = Math.cos(ua);
    { const list = props.filter((p) => !p.spec.near); const gap = 0.75;
      const place = (line, vBase, shift) => {
        const total = line.reduce((acc, p) => acc + p.w, 0) + gap * Math.max(0, line.length - 1); let x = -total / 2 + shift;
        for (const p of line) { const along = x + p.w / 2; const depth = vBase + (vBase ? 0 : ROWZ[p.spec.row || 'mid']); p.u = along; p.v = depth; p.baseX = along * ux + depth * vx; p.baseZ = along * uz + depth * vz; x += p.w + gap; }
      };
      if (list.length <= 5) place(list, 0, 0);
      else {
        // more than five things: two lines (back: buildings and systems; front: the rest), the back line half a step to
        // the side so its props show between the front ones; the story still reads left to right in each line
        let back = list.filter((p) => p.spec.row === 'back'); let front = list.filter((p) => p.spec.row !== 'back');
        if (back.length < 2 || front.length < 2) { const k = Math.ceil(list.length / 2); back = list.slice(0, k); front = list.slice(k); }
        place(back, -1.9, 0.6); place(front, 1.1, -0.6);
      } }
    for (const p of props) if (p.spec.near && byId[p.spec.near]) { const a = byId[p.spec.near]; p.baseX = a.baseX + a.w / 2 * 0.55 + p.w / 2 * 0.4; p.baseZ = a.baseZ + a.d / 2 + p.d / 2 + 0.2; }
    for (const p of props) p.g.position.set(p.baseX, 0, p.baseZ);

    const A = (scene.actions || []).slice().sort((x, y) => x.at - y.at);
    // room for queues in front of their props
    let qMax = 0; for (const a of A) if (a.do === 'queue') qMax = Math.max(qMax, Math.max(a.count || 0, a.fromValue || 0));
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, h1 = 1;
    for (const p of props) { x0 = Math.min(x0, p.baseX - p.w / 2); x1 = Math.max(x1, p.baseX + p.w / 2); z0 = Math.min(z0, p.baseZ - p.d / 2); z1 = Math.max(z1, p.baseZ + p.d / 2); h1 = Math.max(h1, p.h); }
    for (const a of A) if (a.do === 'queue' && byId[a.target]) { const p = byId[a.target]; z1 = Math.max(z1, p.baseZ + p.d / 2 + 0.45 + Math.min(5, qMax) * 0.42); }
    if (!props.length) { x0 = -2; x1 = 2; z0 = -1; z1 = 1; }
    // floor: a white plate with a faint grid around it
    const floor = new THREE.Group(); S.add(floor);
    const PX = (x0 + x1) / 2, PZ = (z0 + z1) / 2;
    // the stage runs along the sequence (camera-horizontal), so its front edge is straight across the frame
    const UA = 34 * Math.PI / 180; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const p of props) { const r = Math.max(p.w, p.d) / 2 * 0.85; const u = p.u != null ? p.u : (p.baseX * Math.cos(UA) - p.baseZ * Math.sin(UA)); const v = p.v != null ? p.v : (p.baseX * Math.sin(UA) + p.baseZ * Math.cos(UA)); u0 = Math.min(u0, u - r); u1 = Math.max(u1, u + r); v0 = Math.min(v0, v - r); v1 = Math.max(v1, v + r + 0.3); }
    for (const a of A) if (a.do === 'queue' && byId[a.target]) { const p = byId[a.target]; const v = (p.v || 0) + p.d / 2 + 0.45 + Math.min(10, qMax) * 0.42 * Math.cos(UA); v1 = Math.max(v1, v); }
    if (!props.length) { u0 = -2; u1 = 2; v0 = -1; v1 = 1; }
    const PW = u1 - u0 + 1.4, PD = v1 - v0 + 1.2; const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
    floor.rotation.y = UA; // local x = along the sequence, local z = depth
    B(floor, C.white, PW, 0.1, PD, uc, -0.1, vc, 1, false);
    { const l = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(PW, 0.1, PD)), lmat(C.muted, 0.9)); l.position.set(uc, -0.05, vc); floor.add(l); }
    { const pts = []; const gx0 = uc - PW / 2 - 2, gx1 = uc + PW / 2 + 2, gz0 = vc - PD / 2 - 1.5, gz1 = vc + PD / 2 + 1.5;
      for (let x = Math.ceil(gx0); x <= gx1; x += 1) pts.push(x, -0.11, gz0, x, -0.11, gz1); for (let z = Math.ceil(gz0); z <= gz1; z += 1) pts.push(gx0, -0.11, z, gx1, -0.11, z);
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); floor.add(new THREE.LineSegments(bg, lmat(C.muted, 0.35))); }

    /* ------------------------------- camera ------------------------------- */
    const rect = o.rect || { x: 0, y: 0, w: canvas.width, h: canvas.height };
    const AZ = 34, EL = 25;
    const center = new THREE.Vector3(PX, h1 * 0.32, PZ);
    function aim(az, el, tgt) { const d = 60, a = az * Math.PI / 180, e = el * Math.PI / 180; cam.position.set(tgt.x + d * Math.cos(e) * Math.sin(a), tgt.y + d * Math.sin(e), tgt.z + d * Math.cos(e) * Math.cos(a)); cam.up.set(0, 1, 0); cam.lookAt(tgt); cam.updateMatrixWorld(true); }
    /** the view (centre offset and half-size, camera space) that holds a box with a little label room, for the whole drift of the camera */
    /** boxes: [x0, x1, y1, z0, z1] each; every prop counts with its own height (a tall prop does not lift the whole view) */
    function fitBoxes(boxes, tgt, pad) {
      const asp = rect.w / rect.h; let lx = 1e9, rx = -1e9, by = 1e9, ty = -1e9; const v = new THREE.Vector3();
      for (let k = -2; k <= 2; k++) { aim(AZ + k * 1.5, EL, tgt); for (const b of boxes) for (const x of [b[0], b[1]]) for (const y of [-0.1, b[2] + 0.55]) for (const z of [b[3], b[4]]) { v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); lx = Math.min(lx, v.x); rx = Math.max(rx, v.x); by = Math.min(by, v.y); ty = Math.max(ty, v.y); } }
      let hw = (rx - lx) / 2 * pad, hh = (ty - by) / 2 * pad; if (hw / hh < asp) hw = hh * asp; else hh = hw / asp;
      return { hw, hh, cx: (lx + rx) / 2, cy: (by + ty) / 2 };
    }
    const fitHalf = (bx0, bx1, by1, bz0, bz1, tgt, pad) => fitBoxes([[bx0, bx1, by1, bz0, bz1]], tgt, pad);
    const boxes = props.map((p) => [p.baseX - p.w / 2 - 0.2, p.baseX + p.w / 2 + 0.2, p.h, p.baseZ - p.d / 2 - 0.2, p.baseZ + p.d / 2 + 0.2]);
    for (const a of A) if (a.do === 'queue' && byId[a.target]) { const p = byId[a.target]; boxes.push([p.baseX - 0.4, p.baseX + 0.4, 1.0, p.baseZ, p.baseZ + p.d / 2 + 0.45 + Math.min(10, qMax) * 0.42]); }
    const full = fitBoxes(boxes.length ? boxes : [[-2, 2, 1, -1, 1]], center, 1.04);

    /* ------------------------------- motions ------------------------------- */
    const ITEM = {
      dot: (g, c) => SP(g, c, 0.16, 0, 0, 0), coin: (g) => CY(g, C.gold, 0.2, 0.2, 0.06, 0, -0.03, 0, 18), cash: (g) => B(g, C.green, 0.42, 0.06, 0.22, 0, -0.03, 0, 1, false),
      box: (g) => B(g, C.sand, 0.3, 0.3, 0.3, 0, -0.15, 0), doc: (g) => B(g, C.white, 0.32, 0.04, 0.42, 0, 0, 0), data: (g, c) => B(g, c, 0.24, 0.24, 0.24, 0, -0.12, 0),
      person: (g, c) => person(g, c, 0, 0, 0.5, true),
    };
    const flows = []; const queues = [];
    for (const a of A) {
      if (a.do === 'flow' && byId[a.from] && byId[a.to]) {
        const rate = a.rate || 2; const T = a.item === 'person' ? 2.4 : 1.4; const s0 = at(a.at), s1 = at(a.until == null ? Math.min(1, a.at + 0.5) : a.until);
        const pool = []; const n = Math.ceil(T * rate) + 2; for (let i = 0; i < n; i++) { const g = new THREE.Group(); (ITEM[a.item] || ITEM.dot)(g, tc(a.tone, C.coral)); g.visible = false; S.add(g); pool.push(g); }
        const pg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(1, 0.02, 0)]);
        const path = new THREE.Line(pg, new THREE.LineDashedMaterial({ color: tc(a.tone, C.coral), dashSize: 0.22, gapSize: 0.16, transparent: true, opacity: 0 })); S.add(path);
        flows.push({ a, rate, T, s0, s1, pool, path, from: byId[a.from], to: byId[a.to] });
      }
      if (a.do === 'queue' && byId[a.target]) {
        const p = byId[a.target]; const n = 10; const people = [];
        for (let i = 0; i < n; i++) { const pg = new THREE.Group(); person(pg, PEOPLE[(i * 5 + 1) % PEOPLE.length], 0, 0, 0.78, true); pg.visible = false; S.add(pg); people.push(pg); }
        queues.push({ a, p, people, s: at(a.at) });
      }
    }
    // the state of each prop at time t: replayed from the actions in order (pure function of t)
    function stateAt(t) {
      const st = {};
      for (const p of props) st[p.id] = { show: 1, popAt: null, dim: 0, alert: 0, alertAt: null, ok: 0, level: p.level == null ? null : p.level, tip: 0, x: p.baseX, z: p.baseZ, gone: null };
      // appear: hidden until their time; everything else pops in at the start, one after another
      const appearAt = {}; for (const a of A) if (a.do === 'appear') a.targets.forEach((id, i) => { if (appearAt[id] == null) appearAt[id] = at(a.at) + i * 0.14; });
      props.forEach((p, i) => { st[p.id].popAt = appearAt[p.id] != null ? appearAt[p.id] : T0 + 0.05 + i * 0.1; });
      // fills start from the first fill's "from" (or empty when filling up, full when draining)
      for (const p of props) { const f = A.find((a) => a.do === 'fill' && a.target === p.id); if (f) st[p.id].level = f.fromLevel != null ? f.fromLevel : (f.level < 0.5 ? 1 : 0.12); }
      for (const a of A) {
        const s = at(a.at); const e = a.until != null ? at(a.until) : null; const id = a.target;
        if (t < s && a.do !== 'fill') continue;
        const k = (dur) => eIO(prog(t, s, s + dur));
        switch (a.do) {
          case 'fill': { const x = st[id]; if (!x) break; const from = x.level == null ? 0 : x.level; if (t >= s) x.level = lerp(from, a.level, k(1.4)); break; }
          case 'dim': for (const tid of a.targets) if (st[tid]) st[tid].dim = Math.max(st[tid].dim, k(0.6) * (e != null ? 1 - eIO(prog(t, e, e + 0.6)) : 1)); break;
          case 'alert': if (st[id]) { const on = e == null || t < e; st[id].alert = on ? Math.min(1, prog(t, s, s + 0.3)) : 1 - prog(t, e, e + 0.4); st[id].alertAt = s; } break;
          case 'ok': if (st[id]) { st[id].ok = k(0.5); st[id].alert = 0; } break;
          case 'tip': if (st[id]) st[id].tip = (a.side === 'left' ? 1 : -1) * 0.21 * spring(t - s); break;
          case 'move': if (st[id] && byId[a.to]) { const p = byId[id], q = byId[a.to];
            // stop beside the target on its own line, never inside it
            const qu = q.u != null ? q.u : q.baseX * ux + q.baseZ * uz, qv = q.v != null ? q.v : q.baseX * vx + q.baseZ * vz; const pu = p.u != null ? p.u : p.baseX * ux + p.baseZ * uz;
            const side = pu <= qu ? -1 : 1; const tu = qu + side * (q.w / 2 + p.w / 2 + 0.3), tv = qv;
            const tx = tu * ux + tv * vx, tz = tu * uz + tv * vz; const kk = eIO(prog(t, s, e != null ? e : s + 2.2)); st[id].x = lerp(st[id].x, tx, kk); st[id].z = lerp(st[id].z, tz, kk); } break;
          case 'shatter': if (st[id]) st[id].gone = s; break;
          default: break;
        }
      }
      return st;
    }
    const shards = {}; for (const a of A) if (a.do === 'shatter' && byId[a.target]) {
      const p = byId[a.target]; const r = rng(a.target.length * 31 + 7); const list = [];
      for (let i = 0; i < 16; i++) { const g = new THREE.Group(); B(g, i % 3 ? tc(p.spec.tone, C.coral) : C.navy, 0.16 + r() * 0.16, 0.12 + r() * 0.14, 0.16 + r() * 0.14, 0, 0, 0, 1, false); g.visible = false; S.add(g);
        list.push({ g, vx: (r() - 0.5) * 3.2, vy: 1.5 + r() * 2.4, vz: (r() - 0.5) * 2.4, ox: (r() - 0.5) * p.w * 0.6, oy: r() * p.h, oz: (r() - 0.5) * p.d * 0.6, rx: r() * 6, ry: r() * 6 }); }
      shards[a.target] = list;
    }
    function opacity(obj, k) { obj.traverse((m) => { if (m.material) { m.material.opacity = (m.material.userData.base == null ? 1 : m.material.userData.base) * k; m.visible = k > 0.01 && m.userData.hide !== true; } }); }

    /* ------------------------------- labels ------------------------------- */
    const chipEls = []; const labels = [];
    for (const a of A) if (a.do === 'label' && byId[a.target]) {
      const el = document.createElement('div'); el.className = 'kc kc-' + (a.tone || 'navy'); el.innerHTML = esc(a.text || '') + (a.value != null ? ' <b></b>' : ''); el.style.display = 'none'; layer.appendChild(el);
      labels.push({ a, el, b: el.querySelector('b'), s: at(a.at), e: a.until != null ? at(a.until) : null }); chipEls.push(el);
    }
    const stamps = []; for (const a of A) if (a.do === 'stamp' && byId[a.target]) {
      const el = document.createElement('div'); el.className = 'kstamp ' + (a.mark === 'check' ? 'ok' : 'no'); el.innerHTML = a.mark === 'check'
        ? '<svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="44"/><path d="M28 50 L42 64 L70 34"/></svg>' : '<svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="44"/><path d="M32 32 L64 64 M64 32 L32 64"/></svg>';
      el.style.display = 'none'; layer.appendChild(el); stamps.push({ a, el, s: at(a.at) });
    }
    const v3 = new THREE.Vector3();
    const toScreen = (x, y, z) => { v3.set(x, y, z).project(cam); return { x: rect.x + (v3.x + 1) / 2 * rect.w, y: rect.y + (1 - v3.y) / 2 * rect.h }; };
    const unitText = (u) => (u ? (/^(rp|\$|usd|idr)$/i.test(u) ? '' : (u === '%' ? '%' : ' ' + u)) : '');
    const unitPre = (u) => (u && /^(rp|\$|usd|idr)$/i.test(u) ? (u.toLowerCase() === 'rp' || u.toLowerCase() === 'idr' ? 'Rp ' : '$') : '');

    /* ------------------------------- render ------------------------------- */
    let lastW = 0;
    function render(t) {
      const st = stateAt(t);
      // camera: gentle drift; "focus" moves in on one prop
      let tgt = center.clone(), hw = full.hw, hh = full.hh, ox = full.cx, oy = full.cy, focusK = 0, focusId = null;
      for (const a of A) if (a.do === 'focus' && byId[a.target]) {
        const s = at(a.at), e = a.until != null ? at(a.until) : null; const k = eIO(prog(t, s, s + 0.9)) * (e != null ? 1 - eIO(prog(t, e, e + 0.9)) : 1);
        if (k > focusK) { focusK = k; focusId = a.target; }
      }
      if (focusId) { const p = byId[focusId]; const ft = new THREE.Vector3(st[focusId].x, p.h * 0.45, st[focusId].z); const f = fitHalf(st[focusId].x - p.w / 2 - 0.9, st[focusId].x + p.w / 2 + 0.9, p.h, st[focusId].z - p.d / 2 - 0.6, st[focusId].z + p.d / 2 + 0.6, ft, 1.15);
        // half way towards the prop, and only so close: the other props stay in the picture
        const fk = focusK * 0.55, fm = o.focusMin || 0.74; tgt.lerp(ft, fk); ox = lerp(ox, f.cx, fk); oy = lerp(oy, f.cy, fk); hw = lerp(hw, Math.max(f.hw, full.hw * fm), focusK); hh = lerp(hh, Math.max(f.hh, full.hh * fm), focusK); }
      aim(AZ + 2.5 * Math.sin((t / D) * Math.PI * 1.2), EL, tgt);
      opacity(floor, clamp((t - T0) / 0.6));
      cam.left = ox - hw; cam.right = ox + hw; cam.top = oy + hh; cam.bottom = oy - hh; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);

      idle.forEach((q) => { q.p.position.y = 0.035 * Math.max(0, Math.sin(t * 2.4 + q.ph)); });
      for (const p of props) {
        const x = st[p.id]; const pop = spring(t - x.popAt); const vis = t >= x.popAt ? clamp(pop * 1.3) : 0;
        let k = vis * (1 - 0.7 * x.dim) * (focusId && focusId !== p.id ? 1 - 0.62 * focusK : 1);
        if (x.gone != null && t >= x.gone) k *= 1 - prog(t, x.gone, x.gone + 0.12);
        p.g.position.set(x.x, 0, x.z); p.inner.scale.setScalar(Math.max(0.001, t >= x.popAt ? 0.55 + 0.45 * pop : 0.001));
        // shake when an alert starts
        if (x.alertAt != null && x.alert > 0) { const q = t - x.alertAt; p.inner.position.x = q >= 0 ? Math.sin(q * 38) * 0.09 * Math.exp(-q * 2.4) : 0; } else p.inner.position.x = 0;
        opacity(p.inner, k);
        if (p.fill && x.level != null) p.fill(x.level);
        if (p.tip) p.tip(x.tip);
        if (p.tick) p.tick(t);
        const ringOn = Math.max(x.alert, x.ok); p.ring.visible = ringOn > 0.01 && k > 0.05;
        if (p.ring.visible) { p.ring.material.color.setHex(x.alert > x.ok ? C.bad : C.good); p.ring.material.opacity = 0.9 * ringOn * k; p.ring.scale.setScalar(x.alert > x.ok ? 1 + 0.07 * Math.sin(t * 8) : 1); }
        const lights = p.lights || []; lights.forEach((l, i) => { l.material.color.setHex(x.alert > 0.5 ? (Math.sin(t * 9 + i) > -0.2 ? C.bad : C.muted) : x.ok > 0.5 ? C.good : (p.spec.kind === 'server' ? (Math.sin(t * 3 + i * 2) > -0.6 ? C.good : C.muted) : C.muted)); });
      }
      // flows: item i leaves at s0 + i/rate and arrives T seconds later
      for (const f of flows) {
        f.pool.forEach((g) => { g.visible = false; });
        const A0 = st[f.a.from], B0 = st[f.a.to]; const walk = f.a.item === 'person';
        const ax = A0.x, az = A0.z, bx = B0.x, bz = B0.z; const ay = walk ? 0 : f.from.h * 0.75, by = walk ? 0 : f.to.h * 0.75;
        { const off = walk ? (f.from.d / 2 + 0.4) : 0; const pos = f.path.geometry.attributes.position; pos.setXYZ(0, ax, 0.02, az + off); pos.setXYZ(1, bx, 0.02, bz + off); pos.needsUpdate = true; f.path.computeLineDistances(); f.path.material.opacity = 0.75 * clamp((t - f.s0) / 0.5) * (1 - prog(t, f.s1 + f.T, f.s1 + f.T + 0.8)); }
        const dist = Math.hypot(bx - ax, bz - az); const apex = Math.max(ay, by) + 0.7 + dist * 0.1;
        const iMax = Math.floor((Math.min(t, f.s1) - f.s0) * f.rate); const iMin = Math.max(0, Math.ceil((t - f.T - f.s0) * f.rate));
        for (let i = iMin; i <= iMax; i++) {
          const u = (t - (f.s0 + i / f.rate)) / f.T; if (u < 0 || u > 1) continue; const g = f.pool[i % f.pool.length];
          const e = eIO(u); const off = walk ? (f.from.d / 2 + 0.4) : 0;
          g.position.set(lerp(ax, bx, e), walk ? 0 : lerp(ay, by, e) + 4 * (apex - Math.max(ay, by)) * e * (1 - e), lerp(az + off, bz + off, e));
          g.visible = true; opacity(g, Math.min(1, u * 8, (1 - u) * 8));
        }
      }
      // queues: people line up in front of a prop, one at a time
      for (const q of queues) {
        const x = st[q.p.id]; const s = q.s; const from = q.a.fromValue || 0, to = q.a.count || 0;
        const n = t < s ? from : Math.round(lerp(from, to, eIO(prog(t, s, s + 0.35 * Math.abs(to - from) + 0.4))));
        q.people.forEach((pg, i) => { pg.visible = i < n && t >= x.popAt; pg.position.set(x.x - 0.15 + (i % 2) * 0.08, 0, x.z + q.p.d / 2 + 0.45 + i * 0.42); if (pg.visible) opacity(pg, 1); });
      }
      for (const id in shards) { const s = st[id].gone; const list = shards[id]; const p = byId[id];
        list.forEach((sh) => { const q = t - s; sh.g.visible = q >= 0 && q < 1.8; if (!sh.g.visible) return; const y = Math.max(0.08, sh.oy + sh.vy * q - 4.9 * q * q);
          sh.g.position.set(st[id].x + sh.ox + sh.vx * q, y, st[id].z + sh.oz + sh.vz * q); sh.g.rotation.set(sh.rx * q, sh.ry * q, 0); opacity(sh.g, 1 - prog(q, 1.1, 1.8)); }); void p; }

      R.setScissorTest(true); const gy = canvas.height - rect.y - rect.h;
      R.setViewport(0, 0, canvas.width, canvas.height); R.setScissor(0, 0, canvas.width, canvas.height); R.clear();
      R.setViewport(rect.x, gy, rect.w, rect.h); R.setScissor(rect.x, gy, rect.w, rect.h);
      R.render(S, cam);

      // labels pinned above their props; pushed apart when they would overlap
      const cw = canvas.clientWidth || canvas.width; const scale = cw / canvas.width; if (scale !== lastW) lastW = scale;
      const live = [];
      for (const L of labels) {
        const p = byId[L.a.target]; const x = st[p.id];
        const on = t >= L.s ? Math.min(1, spring(t - L.s) * 1.3) * (L.e != null ? 1 - prog(t, L.e, L.e + 0.3) : 1) : 0;
        const vis = on * (x.gone != null && t > x.gone ? 0 : 1) * (t >= x.popAt ? 1 : 0);
        if (vis < 0.02) { L.el.style.display = 'none'; continue; }
        if (L.b) { const kk = eOut(prog(t, L.s, L.s + 1.2)); let val = lerp(L.a.fromValue || 0, L.a.value, kk); if (Number.isInteger(L.a.value)) val = Math.round(val); L.b.textContent = unitPre(L.a.unit) + fmtNum(val) + unitText(L.a.unit); }
        L.el.style.display = 'flex'; L.el.style.opacity = vis.toFixed(3);
        const anc = toScreen(x.x, p.h + 0.15, x.z); live.push({ L, ax: anc.x * scale, ay: anc.y * scale, w: L.el.offsetWidth, h: L.el.offsetHeight, s: 0.85 + 0.15 * vis });
      }
      live.sort((a, b) => a.ay - b.ay || a.ax - b.ax);
      const placed = [];
      for (const c of live) {
        let cx = c.ax, cy = c.ay - 34 - c.h / 2;
        for (let pass = 0; pass < 6; pass++) { let moved = false; for (const q of placed) { if (Math.abs(cx - q.cx) < (c.w + q.w) / 2 + 10 && Math.abs(cy - q.cy) < (c.h + q.h) / 2 + 8) { cy = q.cy - (c.h + q.h) / 2 - 10; moved = true; } } if (!moved) break; }
        const lw = (o.bounds && o.bounds.w) || cw, lh = (o.bounds && o.bounds.h) || canvas.clientHeight || canvas.height;
        cx = clamp(cx, c.w / 2 + 8, lw - c.w / 2 - 8); cy = clamp(cy, c.h / 2 + 8, lh - c.h / 2 - 8);
        placed.push({ cx, cy, w: c.w, h: c.h, ax: c.ax, ay: c.ay, el: c.L.el, op: +c.L.el.style.opacity });
        c.L.el.style.transform = 'translate(' + (cx - c.w / 2).toFixed(1) + 'px,' + (cy - c.h / 2).toFixed(1) + 'px) scale(' + c.s.toFixed(3) + ')';
      }
      if (svg) svg.innerHTML = placed.map((q) => '<line x1="' + q.ax.toFixed(1) + '" y1="' + q.ay.toFixed(1) + '" x2="' + q.cx.toFixed(1) + '" y2="' + (q.cy + q.h / 2).toFixed(1) + '" style="opacity:' + q.op + '"/><circle cx="' + q.ax.toFixed(1) + '" cy="' + q.ay.toFixed(1) + '" r="5" style="opacity:' + q.op + '"/>').join('');
      for (const sm of stamps) { const p = byId[sm.a.target]; const x = st[p.id]; const q = t - sm.s; if (q < 0) { sm.el.style.display = 'none'; continue; }
        const c = toScreen(x.x, p.h * 0.55, x.z); const k = spring(q); sm.el.style.display = 'block'; sm.el.style.opacity = String(clamp(q * 5) * (x.gone != null && t > x.gone + 0.5 ? 1 - prog(t, x.gone + 0.5, x.gone + 0.9) : 1));
        sm.el.style.transform = 'translate(' + (c.x * scale - 70).toFixed(1) + 'px,' + (c.y * scale - 70).toFixed(1) + 'px) rotate(-10deg) scale(' + (1.7 - 0.7 * k).toFixed(3) + ')'; }
    }
    return { render, ok: true, info: { full, PW, PD, h1, rect, x0, x1, z0, z1 } };
  }
  window.CaseKit = { mount };
})();
