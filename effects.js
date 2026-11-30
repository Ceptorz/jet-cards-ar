// ===================================================================
//  เอฟเฟกต์บนการ์ด: ไฟไอพ่น (afterburner), เมฆ, และการบิน (บินเข้า / โชว์ / บินวน / บินไปมา)
//  ทุกอย่างอยู่ในพิกัดการ์ด: ระนาบ XY = ผิวการ์ด (กว้าง 1), +Z = ลอยขึ้นจากการ์ด, หัวเครื่องชี้ +Y
// ===================================================================
import * as THREE from 'three';

// ---------- texture จาก canvas (ไม่ต้องโหลดไฟล์ภาพ) ----------
function radialTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([p, col]) => grd.addColorStop(p, col));
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let _glowTex, _cloudTex;
const glowTex = () => (_glowTex ??= radialTexture([
  [0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,200,120,0.8)'], [0.6, 'rgba(255,110,30,0.25)'], [1, 'rgba(255,80,0,0)'],
]));
function cloudTex() {
  if (_cloudTex) return _cloudTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  // ก้อนเมฆ = วงกลมฟุ้ง ๆ หลายวงซ้อนกัน
  for (let i = 0; i < 14; i++) {
    const x = 128 + (Math.random() - 0.5) * 120, y = 128 + (Math.random() - 0.5) * 60;
    const r = 40 + Math.random() * 45;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  _cloudTex = new THREE.CanvasTexture(c); _cloudTex.colorSpace = THREE.SRGBColorSpace;
  return _cloudTex;
}

// ---------- ไฟไอพ่น ----------
const flameVS = `
  varying float vT; varying float vR;
  uniform float uLen;
  void main() {
    vT = clamp(-position.y / uLen, 0.0, 1.0);      // 0 = ปากหัวฉีด, 1 = ปลายเปลว
    vR = length(position.xz);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const flameFS = `
  varying float vT; varying float vR;
  uniform vec3 uColA; uniform vec3 uColB; uniform float uTime; uniform float uPower; uniform float uSeed;
  void main() {
    float flicker = 0.82 + 0.18 * sin(uTime * 47.0 + vT * 23.0 + uSeed) * sin(uTime * 31.0 + uSeed * 3.0);
    float a = pow(1.0 - vT, 1.6) * uPower * flicker;
    vec3 col = mix(uColA, uColB, smoothstep(0.0, 0.8, vT));
    gl_FragColor = vec4(col * a, a);
  }`;

function flameCone(radius, length, colA, colB, seed) {
  const geo = new THREE.ConeGeometry(radius, length, 24, 1, true);
  geo.rotateX(Math.PI);                 // ปลายกรวยชี้ -Y (ไปท้ายเครื่อง)
  geo.translate(0, -length / 2, 0);     // ฐานกรวยอยู่ที่ปากหัวฉีด (y = 0)
  const mat = new THREE.ShaderMaterial({
    vertexShader: flameVS, fragmentShader: flameFS,
    uniforms: {
      uLen: { value: length }, uTime: { value: 0 }, uPower: { value: 1 }, uSeed: { value: seed },
      uColA: { value: new THREE.Color(colA) }, uColB: { value: new THREE.Color(colB) },
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  return new THREE.Mesh(geo, mat);
}

/** ไฟไอพ่นตามตำแหน่งหัวฉีด nozzles = [[x,y,z,r], ...] */
export function makeAfterburner(nozzles, scaleFactor = 1) {
  const group = new THREE.Group();
  const parts = [];
  nozzles.forEach(([x, y, z, r], i) => {
    const n = new THREE.Group();
    n.position.set(x * scaleFactor, y * scaleFactor, z * scaleFactor);
    r *= scaleFactor;
    const outer = flameCone(r * 1.05, r * 9, 0xff8a2a, 0x6a2cff, i * 1.7);
    const core = flameCone(r * 0.7, r * 5, 0xfff4d0, 0xff9a3a, i * 1.7 + 0.5);
    n.add(outer, core);
    // shock diamonds (จุดสว่างเป็นช่วง ๆ ในเปลวไฟ)
    const diamonds = [0.22, 0.42, 0.6].map((p) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex(), color: 0xffd9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      s.position.y = -r * 9 * p; s.userData.base = r * 1.3 * (1 - p * 0.6);
      n.add(s); return s;
    });
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex(), color: 0xff7a20, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    glow.scale.setScalar(r * 5); n.add(glow);
    group.add(n);
    parts.push({ outer, core, diamonds, glow, r, len: r * 9 });
  });
  const light = new THREE.PointLight(0xff7a2a, 0, 0.6, 2);
  const avg = nozzles.reduce((a, n) => a.add(new THREE.Vector3(n[0], n[1], n[2])), new THREE.Vector3())
    .multiplyScalar(scaleFactor / Math.max(1, nozzles.length));
  light.position.copy(avg).add(new THREE.Vector3(0, -0.05, 0));
  group.add(light);

  group.userData.update = (time, power) => {
    for (const p of parts) {
      for (const m of [p.outer, p.core]) { m.material.uniforms.uTime.value = time; m.material.uniforms.uPower.value = power; }
      const stretch = 0.6 + power * 0.6 + Math.sin(time * 60 + p.r) * 0.04;
      p.outer.scale.set(1, stretch, 1); p.core.scale.set(1, stretch, 1);
      p.diamonds.forEach((d, k) => {
        d.position.y = -p.len * stretch * [0.22, 0.42, 0.6][k];
        d.scale.setScalar(d.userData.base * (0.85 + 0.3 * Math.random()));
        d.material.opacity = power * 0.9;
      });
      p.glow.material.opacity = 0.5 + power * 0.5;
    }
    light.intensity = power * (0.012 + Math.random() * 0.004);   // หน่วยการ์ดเล็กมาก จึงต้องใช้ค่าต่ำ
  };
  return group;
}

// ---------- เมฆ ----------
/** ชั้นเมฆที่ไหลผ่านการ์ดจากขอบบนลงล่าง (ให้รู้สึกว่าเครื่องบินกำลังบินไปข้างหน้า) */
export function makeClouds(count = 12, aspect = 0.5628) {
  const group = new THREE.Group();
  const halfH = aspect / 2 + 0.15;
  const items = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.SpriteMaterial({ map: cloudTex(), transparent: true, depthWrite: false, opacity: 0 });
    const s = new THREE.Sprite(m);
    const size = 0.22 + Math.random() * 0.22;
    s.scale.set(size * 1.6, size, 1);
    s.position.set((Math.random() - 0.5) * 1.2, (Math.random() * 2 - 1) * halfH, 0.03 + Math.random() * 0.16);
    s.userData = { speed: 0.05 + Math.random() * 0.05, maxOp: 0.35 + Math.random() * 0.3 };
    group.add(s); items.push(s);
  }
  // rot = หมุนรูปเมฆบนจอ (เรเดียน): ถือมือถือตะแคงโดยจอยังเป็นแนวตั้ง ต้องหมุน 90° ไม่งั้นเมฆจะดูเป็นแท่งตั้ง
  group.userData.rot = 0;
  group.userData.update = (dt, speedMul, fade, rot = 0) => {
    group.userData.rot = rot;
    for (const s of items) {
      s.position.y -= s.userData.speed * speedMul * dt;
      if (s.position.y < -halfH) {                       // วนกลับไปขอบบน
        s.position.y = halfH; s.position.x = (Math.random() - 0.5) * 1.2;
      }
      // จาง ๆ ตอนเข้า/ออกขอบ
      const edge = Math.min(1, (halfH - Math.abs(s.position.y)) / 0.15, (0.75 - Math.abs(s.position.x)) / 0.15);
      s.material.opacity = Math.max(0, edge) * s.userData.maxOp * fade;
      s.material.rotation = rot;
    }
  };
  return group;
}

// ---------- เส้นไอน้ำ / ควัน (อนุภาคแบบ sprite) ----------
let _puffTex;
const puffTex = () => (_puffTex ??= radialTexture([
  [0, 'rgba(255,255,255,0.9)'], [0.4, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)'],
]));
/**
 * กลุ่มอนุภาคควัน/ไอน้ำ ใส่ไว้ใน anchor ของการ์ด (ไม่ขยับตามเครื่องบิน จึงเห็นเป็นเส้นลากตามหลัง)
 * emit(localPos, {strength, color, life, size0, size1, vel})
 */
export function makePuffs(max = 420) {
  const group = new THREE.Group();
  const items = [];
  for (let i = 0; i < max; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex(), transparent: true, depthWrite: false, opacity: 0 }));
    sp.visible = false; sp.userData = { age: 0, life: 1, op: 0, s0: 0.01, s1: 0.04, vel: new THREE.Vector3() };
    group.add(sp); items.push(sp);
  }
  let next = 0;
  group.userData.emit = (pos, o = {}) => {
    const sp = items[next]; next = (next + 1) % max;
    const d = sp.userData;
    sp.position.copy(pos); sp.visible = true;
    d.age = 0; d.life = o.life ?? 1.3; d.op = o.strength ?? 0.6;
    d.s0 = o.size0 ?? 0.012; d.s1 = o.size1 ?? 0.045;
    d.vel.copy(o.vel ?? new THREE.Vector3(0, 0, 0.01));
    sp.material.color.set(o.color ?? 0xffffff);
  };
  group.userData.update = (dt) => {
    for (const sp of items) {
      if (!sp.visible) continue;
      const d = sp.userData; d.age += dt;
      const u = d.age / d.life;
      if (u >= 1) { sp.visible = false; continue; }
      sp.position.addScaledVector(d.vel, dt);
      sp.scale.setScalar(d.s0 + (d.s1 - d.s0) * Math.sqrt(u));
      sp.material.opacity = d.op * (1 - u) * Math.min(1, u * 8);
    }
  };
  group.userData.clear = () => items.forEach((sp) => (sp.visible = false));
  return group;
}

// ---------- พลุลวง (flare) ----------
/** พลุลวง: จุดไฟสว่างร่วงจากใต้ท้องเครื่อง กระจายออกสองข้าง แล้วตกลงหาการ์ด ทิ้งควันจาง ๆ */
export function makeFlares(max = 40) {
  const group = new THREE.Group();
  const items = [];
  for (let i = 0; i < max; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex(), color: 0xffc070, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
    }));
    sp.visible = false; sp.userData = { age: 0, life: 2.2, vel: new THREE.Vector3() };
    group.add(sp); items.push(sp);
  }
  let next = 0;
  /** burst(origin, back, right, n) — ทุกค่าอยู่ในพิกัดของ group (การ์ด) */
  group.userData.burst = (origin, back, right, n = 8) => {
    for (let i = 0; i < n; i++) {
      const sp = items[next]; next = (next + 1) % max;
      const side = i % 2 ? 1 : -1, k = Math.floor(i / 2);
      sp.position.copy(origin); sp.visible = true;
      sp.userData.age = -k * 0.09;                       // ปล่อยเป็นคู่ ๆ ต่อเนื่อง
      sp.userData.life = 1.8 + Math.random() * 0.6;
      sp.userData.vel.copy(back).multiplyScalar(0.18 + Math.random() * 0.08)
        .addScaledVector(right, side * (0.12 + k * 0.03 + Math.random() * 0.05))
        .add(new THREE.Vector3(0, 0, 0.06 + Math.random() * 0.04));
      sp.material.opacity = 0;
    }
  };
  // คืนตำแหน่งพลุที่กำลังลุก เพื่อให้หน้าเว็บปล่อยควันตาม
  group.userData.update = (dt, onSmoke) => {
    for (const sp of items) {
      if (!sp.visible) continue;
      const d = sp.userData; d.age += dt;
      if (d.age < 0) continue;                          // ยังไม่ถึงคิวปล่อย
      const u = d.age / d.life;
      if (u >= 1) { sp.visible = false; continue; }
      d.vel.multiplyScalar(Math.exp(-1.6 * dt));        // แรงต้านอากาศ
      d.vel.z -= 0.22 * dt;                             // ตกลงหาการ์ด
      sp.position.addScaledVector(d.vel, dt);
      if (sp.position.z < 0.01) { sp.position.z = 0.01; d.vel.set(0, 0, 0); }
      const flick = 0.75 + Math.random() * 0.25;
      sp.material.opacity = (u < 0.75 ? 1 : (1 - u) / 0.25) * flick;
      sp.scale.setScalar(0.035 * (1 - u * 0.5) * flick);
      if (onSmoke && Math.random() < 0.6) onSmoke(sp.position, 1 - u);
    }
  };
  return group;
}

// ---------- ฟ้าแลบในเมฆ ----------
/** เพิ่มฟ้าแลบให้ชั้นเมฆ: แวบสว่างในก้อนเมฆสุ่มทุก 4–10 วินาที; update คืนค่าความสว่าง 0..1 */
export function addLightning(clouds) {
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex(), color: 0xcfe0ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
  }));
  flash.scale.set(0.55, 0.4, 1);
  clouds.add(flash);
  let wait = 3 + Math.random() * 4, t = -1;
  // รูปแบบแวบ: สว่าง-ดับ-สว่างน้อย-ดับ (วินาที, ความสว่าง)
  const pattern = [[0, 1], [0.06, 0.15], [0.12, 0.8], [0.2, 0.05], [0.28, 0.45], [0.42, 0]];
  const level = (x) => {
    for (let i = 1; i < pattern.length; i++) if (x < pattern[i][0]) {
      const [a, va] = pattern[i - 1], [b, vb] = pattern[i]; return va + (vb - va) * (x - a) / (b - a);
    }
    return 0;
  };
  clouds.userData.updateLightning = (dt, enabled, onStrike) => {
    if (t < 0) {
      if (!enabled) { flash.material.opacity = 0; return 0; }
      wait -= dt;
      if (wait <= 0) {
        const kids = clouds.children.filter((c) => c !== flash);
        const c = kids[Math.floor(Math.random() * kids.length)];
        flash.position.copy(c.position); flash.position.z += 0.01;
        t = 0; onStrike && onStrike();
      }
      return 0;
    }
    t += dt;
    const v = level(t);
    flash.material.opacity = v;
    flash.material.rotation = clouds.userData.rot ?? 0;
    if (t > 0.45) { t = -1; wait = 4 + Math.random() * 6; flash.material.opacity = 0; }
    return v;
  };
  return clouds;
}

// ---------- การบิน ----------
export const MODES = {
  show:   'โชว์',      // ลอยกลางการ์ดหมุนรอบตัว
  orbit:  'บินวน',     // บินเป็นวงรีรอบการ์ด
  figure8:'บินไปมา',   // บินเลขแปดข้ามการ์ด
};
const ease = (u) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
const smoother = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * u * (u * (u * 6 - 15) + 10); };
export const TRICKS = {
  roll:  { name: 'ควงสว่าน', dur: 1.6 },
  loop:  { name: 'ตีลังกา', dur: 2.6 },
  cobra: { name: 'คอบร้า',  dur: 2.4 },
  sonic: { name: 'เจาะกำแพงเสียง', dur: 6.0 },   // ความยาวจริงคำนวณจาก SONIC_SEG
};
// เส้นทางเจาะกำแพงเสียง (พิกัดการ์ด): อ้อมออกไปตั้งหลักด้านหลัง -> พุ่งผ่านกลางการ์ด -> วนกลับ
// แต่ละช่วงมีเวลาของตัวเอง ช่วงที่ 2–3 คือช่วงพุ่ง (สั้นมาก = เร็วมาก)
// เส้นทาง 3 รอบ: ตั้งหลัก -> [พุ่ง 1: ล่าง->บน] -> วนขวา -> [พุ่ง 2: ขวาบน->ซ้ายล่าง] -> วนซ้าย
//               -> [พุ่ง 3: ซ้าย->ขวา] -> ขากลับ (Dubins: เลี้ยว-ตรง-เลี้ยว) เข้าท่าปกติ
const SONIC_FIXED = [0.45, 0.4, 0.35, 0.32, 0.13, 0.13,    // ตั้งหลัก + พุ่ง 1 (เริ่มที่ช่วง 4)
  0.36, 0.34, 0.3, 0.13, 0.13,                               // วนขวา + พุ่ง 2 (เริ่มที่ช่วง 9)
  0.34, 0.34, 0.3, 0.13, 0.13];                              // วนซ้าย + พุ่ง 3 (เริ่มที่ช่วง 14)
const SONIC_RET_N = 6, SONIC_RET_T = 2.1;                    // ขากลับ 6 ช่วง รวม 2.1 วินาที
const SONIC_SEG = [...SONIC_FIXED, ...Array(SONIC_RET_N).fill(SONIC_RET_T / SONIC_RET_N)];
const SONIC_DASHES = [4, 9, 14];   // ช่วงที่เริ่มพุ่ง (ทะลุความเร็วเสียง) ทั้ง 3 รอบ

/**
 * Dubins path (เลี้ยว-ตรง-เลี้ยว รัศมี R) จากจุด p0 หัวทิศ h0 ไปจุด p1 หัวทิศ h1 (มุมแบบ atan2 ของทิศบิน)
 * คืนจุดที่แบ่งระยะเท่า ๆ กัน n+1 จุด — ทิศหัวเปลี่ยนต่อเนื่องเสมอ ไม่มีหยุดแล้วถอยกลับ
 */
function dubinsPoints(p0, h0, p1, h1, R, n) {
  const TAU = Math.PI * 2, mod = (a) => ((a % TAU) + TAU) % TAU;
  const best = { len: Infinity };
  for (const t1 of [1, -1]) for (const t2 of [1, -1]) {          // +1 = เลี้ยวซ้าย, -1 = เลี้ยวขวา
    const c0 = { x: p0.x - Math.sin(h0) * R * t1, y: p0.y + Math.cos(h0) * R * t1 };
    const c1 = { x: p1.x - Math.sin(h1) * R * t2, y: p1.y + Math.cos(h1) * R * t2 };
    const dx = c1.x - c0.x, dy = c1.y - c0.y, D = Math.hypot(dx, dy), th = Math.atan2(dy, dx);
    const cands = t1 === t2 ? [th] : (D < 2 * R ? [] : [th + t1 * Math.asin(2 * R / D), th - t1 * Math.asin(2 * R / D)]);
    for (const phi of cands) {
      const a1 = t1 > 0 ? mod(phi - h0) : mod(h0 - phi), a2 = t2 > 0 ? mod(h1 - phi) : mod(phi - h1);
      // จุดออกจากโค้งแรก / เข้าโค้งที่สอง แล้วตรวจว่าเส้นตรงไปทางเดียวกับ phi จริง
      const e0 = { x: c0.x + Math.sin(h0 + t1 * a1) * R * t1, y: c0.y - Math.cos(h0 + t1 * a1) * R * t1 };
      const s1 = { x: c1.x + Math.sin(h1 - t2 * a2) * R * t2, y: c1.y - Math.cos(h1 - t2 * a2) * R * t2 };
      const lx = s1.x - e0.x, ly = s1.y - e0.y, L = Math.hypot(lx, ly);
      if (L > 1e-6 && (lx * Math.cos(phi) + ly * Math.sin(phi)) < L * 0.999) continue;
      const len = R * a1 + L + R * a2;
      if (len < best.len) Object.assign(best, { len, t1, t2, a1, a2, L, c0, phi });
    }
  }
  const pts = [];
  for (let i = 0; i <= n; i++) {
    let d = (best.len * i) / n;
    let x, y;
    if (d <= R * best.a1) {                                       // โค้งแรก
      const ang = h0 + best.t1 * (d / R);
      x = best.c0.x + Math.sin(ang) * R * best.t1; y = best.c0.y - Math.cos(ang) * R * best.t1;
    } else if ((d -= R * best.a1) <= best.L) {                     // เส้นตรง
      const ang = h0 + best.t1 * best.a1;
      const sx = best.c0.x + Math.sin(ang) * R * best.t1, sy = best.c0.y - Math.cos(ang) * R * best.t1;
      x = sx + Math.cos(best.phi) * d; y = sy + Math.sin(best.phi) * d;
    } else {                                                       // โค้งที่สอง (ถอยจากปลายทาง)
      const back = best.len * (1 - i / n);
      const ang = h1 - best.t2 * (back / R);
      const c1x = p1.x - Math.sin(h1) * R * best.t2, c1y = p1.y + Math.cos(h1) * R * best.t2;
      x = c1x + Math.sin(ang) * R * best.t2; y = c1y - Math.cos(ang) * R * best.t2;
    }
    pts.push({ x, y });
  }
  return pts;
}
const SONIC_T = SONIC_SEG.reduce((a, b) => a + b, 0);
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return new THREE.Vector3(
    0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    0.5 * (2 * p1.z + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3));
}
const wrapPI = (d) => ((((d + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;

/**
 * ควบคุมท่าบินของเครื่องบินหนึ่งลำ
 * โครงสร้าง: pivot (ตำแหน่ง + หันหัว) -> pitch (เชิดหัว) -> bank (เอียงปีก) -> โมเดล + ไฟไอพ่น
 */
export class FlightController {
  constructor(lift = 0.25) {
    this.lift = lift;
    this.pivot = new THREE.Group();
    this.pitchG = new THREE.Group(); this.bankG = new THREE.Group();
    this.pivot.add(this.pitchG); this.pitchG.add(this.bankG);
    this.mode = 'show';
    this.t = 0; this.modeT = 0;
    this.state = this._intro(1);           // เริ่มที่ปลายเส้นทางบินเข้า
    this.from = null; this.blend = 1;
    this.introT = 0; this.introDur = 2.2; this.inIntro = false;
    this.power = 0.5;
    this.trick = null;        // ท่าพิเศษที่กำลังเล่น { type, t, dur }
    this.events = [];         // เหตุการณ์ให้หน้าเว็บนำไปเล่นเสียง/พลุ: 'boom', 'flares', 'trick:<type>', 'trickEnd'
    this.view = this.state;   // ท่าที่แสดงจริง (ท่าหลัก + ท่าพิเศษ)
    this.sonicCone = 0;       // ความเข้มกรวยไอน้ำ 0..1 (ช่วงพุ่งเร็วเหนือเสียง)
    this.lastSonic = null;    // { pos, dir } จุดที่ทะลุความเร็วเสียง (ใช้วาดวงคลื่นกระแทก)
    this.pathFn = null;       // เส้นทางจากภายนอก (โหมดดวล) : (t) => Vector3
  }
  get root() { return this.bankG; }

  /** เล่นท่าพิเศษ: 'roll' ควงสว่าน, 'loop' ตีลังกา, 'cobra' คอบร้า — คืน false ถ้ายังเล่นท่าเดิมอยู่ */
  playTrick(type) {
    if (this.trick || !TRICKS[type]) return false;
    this.trick = { type, t: 0, dur: type === 'sonic' ? SONIC_T : TRICKS[type].dur, fired: {} };
    this.events.push('trick:' + type);
    return true;
  }
  get busy() { return !!this.trick || this.inIntro; }

  // เจาะกำแพงเสียง: แทนที่ท่าหลักทั้งหมดด้วยเส้นทางพิเศษ แล้วค่อย ๆ กลืนกลับตอนต้น/ท้าย
  _sonic(base, tr) {
    const L = this.lift, b = base.pos;
    const V = (x, y, z) => new THREE.Vector3(x, y, L + z);
    // ช่วงท้าย: วนอ้อมไปด้านหลังของ "ทิศหัวเครื่องของท่าปกติ" แล้วบินตรงเข้าจุดเดิม
    // -> มาถึงโดยหันหน้าตรงกับท่าปกติพอดี ไม่ต้องหมุนตัวอยู่กับที่ตอนจบ
    // ใช้ท่าปกติ "ณ เวลาจบท่า" (modeT + เวลาที่เหลือ = ค่าคงที่ตลอดท่า) -> จุดอ้อมไม่ขยับ/ไม่สลับข้างกลางทาง
    const end = this._mode(this.modeT + (SONIC_T - tr.t));
    const fx = -Math.sin(end.yaw), fy = Math.cos(end.yaw);             // ทิศหน้าของท่าปกติตอนจบ
    const rx = fy, ry = -fx;                                            // ทิศขวา
    const e = end.pos;
    // ขากลับ: Dubins จากทางออกพุ่งรอบ 3 (หัวไปทาง +x) ไปจุดท่าปกติ (หัวตามทิศท่าปกติตอนจบ) — คำนวณครั้งเดียวต่อท่า
    if (!tr.ret) {
      const exitP = { x: 0.95, y: -0.03 }, endYaw = Math.atan2(fy, fx);
      tr.ret = dubinsPoints(exitP, 0, e, endYaw, 0.32, SONIC_RET_N).slice(1, -1)
        .map((q, i, arr) => V(q.x, q.y, 0.14 - 0.1 * (i + 1) / (arr.length + 1)));
    }
    const pts = [b,
      V(-0.45, -0.35, 0.1), V(-0.55, -0.85, 0.16), V(-0.2, -1.05, 0.1),      // ตั้งหลัก
      V(0, -0.7, 0.04), V(0, 0, 0), V(0, 0.95, 0.04),                           // พุ่ง 1: ล่าง -> บน
      V(0.45, 1.35, 0.14), V(0.95, 1.05, 0.16),                                 // วนขวา
      V(0.6, 0.72, 0.1), V(0, 0, 0.08), V(-0.6, -0.72, 0.08),                  // พุ่ง 2: ขวาบน -> ซ้ายล่าง (สูงขึ้นนิด)
      V(-1.05, -0.8, 0.12), V(-1.2, -0.25, 0.14),                               // วนซ้าย
      V(-0.8, 0.03, 0.0), V(0, 0, -0.03), V(0.95, -0.03, -0.02),               // พุ่ง 3: ซ้าย -> ขวา (ต่ำลงนิด)
      ...tr.ret, b];                                                             // ขากลับ Dubins -> ท่าปกติ                                                       // วนกลับเข้าท่าปกติ
    const at = (tau) => {
      tau = Math.min(SONIC_T - 1e-6, Math.max(0, tau));
      let i = 0, acc = 0;
      while (tau > acc + SONIC_SEG[i]) { acc += SONIC_SEG[i]; i++; }
      const P = (k) => pts[Math.min(pts.length - 1, Math.max(0, k))];
      return catmull(P(i - 1), P(i), P(i + 1), P(i + 2), (tau - acc) / SONIC_SEG[i]);
    };
    const tau = tr.t;
    const p = this._fromPath(at, tau, 0.012, 0.75, false, 0.3);
    // ทะลุความเร็วเสียง 3 ครั้ง (ต้นช่วงพุ่งแต่ละรอบ): บูม + วงคลื่นกระแทก + กรวยไอน้ำ
    const segStart = (k) => SONIC_SEG.slice(0, k).reduce((acc, x) => acc + x, 0);
    let cone = 0;
    SONIC_DASHES.forEach((k, n) => {
      const breakAt = segStart(k), dashEnd = breakAt + SONIC_SEG[k] + SONIC_SEG[k + 1];
      if (tau >= breakAt && !tr.fired['sonic' + n]) {
        tr.fired['sonic' + n] = true;
        const dir = at(breakAt + 0.02).sub(at(breakAt)).normalize();
        this.lastSonic = { pos: at(breakAt), dir, pass: n + 1 };
        this.events.push('sonic');
      }
      const c = tau < breakAt - 0.05 ? 0 : tau < breakAt ? (tau - breakAt + 0.05) / 0.05 :
        tau < dashEnd ? 1 : Math.max(0, 1 - (tau - dashEnd) / 0.25);
      cone = Math.max(cone, c);
    });
    this.sonicCone = cone;
    // กลืนเข้า/ออกจากท่าหลัก 0.35 วินาที
    const w = smoother(tau / 0.35) * smoother((SONIC_T - tau) / 0.35);
    // ส่วนต่างทิศหัวเครื่องต้องต่อเนื่อง (ห้ามกระโดดข้าม ±180° ระหว่างกลืนท่า)
    // ช่วงกลางท่า (w = 1) ใช้ทิศของเส้นทางตรง ๆ และไม่สะสมมุม — เริ่มนับใหม่ทุกครั้งที่เข้าช่วงกลืน
    // (ถ้าสะสมไว้ตลอดท่า เส้นทางวนครบรอบจะทำให้ตอนจบเครื่องบินหมุนคลายมุมอยู่กับที่ 1 รอบ)
    let d = wrapPI(p.yaw - base.yaw);
    if (w >= 0.999) tr.lastD = undefined;
    else {
      if (tr.lastD !== undefined) { while (d - tr.lastD > Math.PI) d -= Math.PI * 2; while (d - tr.lastD < -Math.PI) d += Math.PI * 2; }
      tr.lastD = d;
    }
    return {
      pos: b.clone().lerp(p.pos, w), yaw: base.yaw + d * w,
      pitch: THREE.MathUtils.lerp(base.pitch, p.pitch, w), bank: THREE.MathUtils.lerp(base.bank, p.bank, w),
      size: THREE.MathUtils.lerp(base.size, p.size, w),
    };
  }

  // คืนค่าที่ต้องบวกเพิ่มจากท่าหลัก ตามท่าพิเศษที่กำลังเล่น
  _trickOffset(base) {
    const tr = this.trick; if (!tr) return null;
    const u = Math.min(1, tr.t / tr.dur);
    const once = (key, at) => { if (u >= at && !tr.fired[key]) { tr.fired[key] = true; this.events.push(key.split('@')[0]); } };
    const fwd = new THREE.Vector3(-Math.sin(base.yaw), Math.cos(base.yaw), 0);
    const o = { pos: new THREE.Vector3(), pitch: 0, bank: 0 };
    if (tr.type === 'roll') {
      // ควงสว่าน: หมุนรอบลำตัว 1 รอบ + ยกตัวขึ้นเล็กน้อย
      o.bank = -Math.PI * 2 * smoother(u);
      o.pos.z = 0.05 * Math.sin(Math.PI * u);
      o.pos.addScaledVector(fwd, 0.06 * Math.sin(Math.PI * u));
      once('flares@a', 0.15);
    } else if (tr.type === 'loop') {
      // ตีลังกา: วงกลมแนวตั้งรัศมี R หัวเครื่องหมุนตามวง
      const th = Math.PI * 2 * smoother(u), R = 0.17;
      o.pos.addScaledVector(fwd, R * Math.sin(th)); o.pos.z = R * (1 - Math.cos(th));
      o.pitch = th;
      once('flares@top', 0.5);
    } else if (tr.type === 'cobra') {
      // คอบร้า: เชิดหัวเกือบตั้งฉาก (~100°) ค้างไว้ แล้วกดหัวกลับ
      const up = smoother(Math.min(1, u / 0.3)), down = smoother(Math.max(0, (u - 0.6) / 0.4));
      const k = up * (1 - down);
      o.pitch = 1.75 * k;
      o.pos.z = 0.04 * k; o.pos.addScaledVector(fwd, -0.04 * k);
      o.bank = -base.bank * k;           // ปีกตั้งระดับตอนเชิดหัว
      once('flares@a', 0.35);
    }
    return o;
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode; this.modeT = 0;
    this._startBlend(this.state);
  }
  // เริ่มเปลี่ยนท่าแบบนุ่มนวล: จำทิศหัวเครื่องเริ่มต้นเป็น "ส่วนต่าง" จากท่าใหม่ แล้วค่อย ๆ ลดลงเหลือ 0
  // (ไม่ใช้การหาทางหมุนที่สั้นที่สุดทุกเฟรม เพราะถ้าต่างกันเกือบ 180° ทิศจะสลับข้างกลางทาง)
  _startBlend(s) {
    this.from = { ...s, pos: s.pos.clone() }; this.blend = 0;
    this.yawOffset = wrapPI(s.yaw - this._mode(this.modeT).yaw);
  }
  playIntro() { this.inIntro = true; this.introT = 0; this._boomed = false; }

  // เส้นทางบินเข้า: เริ่มนอกการ์ดด้านล่างซ้าย สูง ๆ แล้วโค้งเข้ามาหยุดกลางการ์ด
  _intro(u) {
    const p0 = new THREE.Vector3(-1.1, -1.3, 0.9), p1 = new THREE.Vector3(-0.7, -0.2, 0.55);
    // p2 อยู่ตรงแนวกลางการ์ด -> เครื่องบินเข้ามาหยุดโดยหัวชี้ขึ้นขอบบนพอดี
    const p2 = new THREE.Vector3(0, -0.6, this.lift + 0.05), p3 = new THREE.Vector3(0, 0, this.lift);
    const at = (v) => new THREE.Vector3()
      .addScaledVector(p0, (1 - v) ** 3).addScaledVector(p1, 3 * (1 - v) ** 2 * v)
      .addScaledVector(p2, 3 * (1 - v) * v * v).addScaledVector(p3, v ** 3);
    return this._fromPath(at, ease(u), 0.01, 0.9, true, 0.2);
  }
  // clamp01 = true เฉพาะเส้นทางบินเข้า (พารามิเตอร์ 0..1) ส่วนท่าบินวนใช้เวลาไม่จำกัด
  // bankGain = เอียงปีกมากน้อยแค่ไหนต่อความเร็วในการเลี้ยว
  _fromPath(at, v, dv, size, clamp01 = false, bankGain = 0.36) {
    // ช่วง 0..1 ของเส้นทางบินเข้า: ขยับจุดคำนวณทิศไม่ให้ชนขอบ (ไม่งั้นที่ปลายทางจะคำนวณการเลี้ยวผิด)
    const vc = clamp01 ? Math.min(1 - dv, Math.max(dv, v)) : v;
    const pos = at(v), ahead = at(vc + dv), back = at(vc - dv), mid = at(vc);
    const vel = ahead.clone().sub(back);
    const flat = Math.hypot(vel.x, vel.y);
    if (flat < 1e-6) return { pos, yaw: 0, pitch: 0, bank: 0, size };
    const yaw = Math.atan2(vel.y, vel.x) - Math.PI / 2;
    const pitch = Math.atan2(vel.z, flat) * 0.8;
    // เอียงปีกตามความโค้งของเส้นทาง
    const a1 = Math.atan2(mid.y - back.y, mid.x - back.x), a2 = Math.atan2(ahead.y - mid.y, ahead.x - mid.x);
    const turn = wrapPI(a2 - a1);
    const bank = THREE.MathUtils.clamp(-(turn / dv) * bankGain, -0.8, 0.8);   // สูงสุด ~45°
    return { pos, yaw, pitch, bank, size };
  }
  _mode(t) {
    const L = this.lift;
    if (this.mode === 'dogfight' && this.pathFn) return this._fromPath(this.pathFn, t, 0.02, 0.42);   // ย่อลงตอนดวล ไม่ให้ทับกัน
    if (this.mode === 'orbit') {
      const w = 0.9;
      return this._fromPath((tt) => new THREE.Vector3(Math.cos(tt * w) * 0.42, Math.sin(tt * w) * 0.3, L + 0.04 * Math.sin(tt * w * 2)), t, 0.02, 0.6);
    }
    if (this.mode === 'figure8') {
      const w = 0.7;
      return this._fromPath((tt) => new THREE.Vector3(Math.sin(tt * w) * 0.5, Math.sin(tt * w * 2) * 0.22, L + 0.06 * Math.cos(tt * w * 2)), t, 0.02, 0.6);
    }
    // show: ลอยกลางการ์ด หมุนช้า ๆ ขึ้นลงเบา ๆ
    return { pos: new THREE.Vector3(0, 0, L + Math.sin(t * 2) * 0.015), yaw: t * 0.5, pitch: 0, bank: Math.sin(t * 1.3) * 0.08, size: 0.9 };
  }

  update(dt) {
    this.t += dt; this.modeT += dt;
    let s;
    if (this.inIntro) {
      this.introT += dt;
      const u = this.introT / this.introDur;
      s = this._intro(u);
      if (u >= 1) {                          // จบการบินเข้า -> ค่อย ๆ เข้าสู่ท่าบินปัจจุบัน
        this.inIntro = false; this.modeT = 0;
        this._startBlend(s);
      }
    } else {
      s = this._mode(this.modeT);
      if (this.blend < 1) {
        this.blend = Math.min(1, this.blend + dt / 1.2);
        const k = ease(this.blend), f = this.from;
        s = {
          pos: f.pos.clone().lerp(s.pos, k), yaw: s.yaw + this.yawOffset * (1 - k),
          pitch: THREE.MathUtils.lerp(f.pitch, s.pitch, k), bank: THREE.MathUtils.lerp(f.bank, s.bank, k),
          size: THREE.MathUtils.lerp(f.size, s.size, k),
        };
      }
    }
    this.state = s;
    // ท่าพิเศษซ้อนบนท่าหลัก (ไม่เปลี่ยน this.state เพื่อให้การเปลี่ยนท่ายังนุ่มเหมือนเดิม)
    let v = s;
    this.sonicCone = 0;
    if (this.trick && this.trick.type === 'sonic') {
      this.trick.t += dt;
      v = this._sonic(s, this.trick);
      // จำกัดความเร็วหมุนหัวเครื่อง ~400°/วินาที: เส้นทางเลี้ยวแรงแค่ไหนก็ไม่สะบัดหัวทันที
      const tr = this.trick;
      if (tr.yawOut === undefined) tr.yawOut = this.view.yaw;
      const maxTurn = 7 * dt;
      tr.yawOut += THREE.MathUtils.clamp(wrapPI(v.yaw - tr.yawOut), -maxTurn, maxTurn);
      v = { ...v, yaw: tr.yawOut };
      if (this.trick.t >= this.trick.dur) { this.trick = null; this.events.push('trickEnd'); }
    } else if (this.trick) {
      this.trick.t += dt;
      const o = this._trickOffset(s);
      v = { ...s, pos: s.pos.clone().add(o.pos), pitch: s.pitch + o.pitch, bank: s.bank + o.bank };
      if (this.trick.t >= this.trick.dur) { this.trick = null; this.events.push('trickEnd'); }
    }
    // เสียงบูมตอนบินเข้าเร็ว ๆ
    if (this.inIntro && !this._boomed && this.introT > this.introDur * 0.3) { this._boomed = true; this.events.push('boom'); }
    if (!this.inIntro) this._boomed = false;
    this.view = v;
    this.pivot.position.copy(v.pos);
    this.pivot.rotation.z = v.yaw;
    this.pitchG.rotation.x = v.pitch;
    this.bankG.rotation.y = v.bank;
    this.pivot.scale.setScalar(v.size);
    // แรงไอพ่น: แรงสุดตอนบินเข้า/ท่าพิเศษ, กลาง ๆ ตอนบิน, เบาตอนโชว์
    const target = (this.inIntro || this.trick) ? 1.0 : this.mode === 'show' ? 0.5 : 0.85;
    this.power += (target - this.power) * Math.min(1, dt * 3);
  }
}

// ---------- ดวลสองการ์ด ----------
/**
 * เครื่องบินสองลำบินเลขแปดอ้อมการ์ดสองใบ ลำหลังไล่ลำหน้า
 * ทุกตำแหน่งอยู่ใน "กรอบร่วม" = พิกัดของการ์ดใบแรก; c1 = ตำแหน่งการ์ดใบที่สองในกรอบนั้น (อัปเดตทุกเฟรม)
 * events: 'lock' (ลำหลังล็อกเป้า), 'evade' (ลำหน้าหลบด้วยท่าประจำลำ), 'flyby' (ตัดผ่านกลาง)
 */
export class Dogfight {
  constructor() {
    this.active = false; this.c1 = new THREE.Vector3(1.3, 0, 0); this.events = [];
  }
  _path(lag, dz) {
    return (t) => {
      const tt = t - lag, w = 0.55;
      const c1 = this.c1, M = new THREE.Vector3(c1.x / 2, c1.y / 2, 0);
      const D = Math.max(0.6, Math.hypot(c1.x, c1.y));
      const ux = c1.x / D, uy = c1.y / D, nx = -uy, ny = ux;
      const a = D / 2 + 0.45, b = 0.45;          // วงบินกว้างขึ้น = บินเร็วขึ้น = ห่างกันมากขึ้น
      const sx = Math.sin(tt * w) * a, sy = Math.sin(tt * w * 2) * b;
      return new THREE.Vector3(M.x + ux * sx + nx * sy, M.y + uy * sx + ny * sy,
        this.lift + dz + 0.07 * Math.sin(tt * w + 1));
    };
  }
  /** leader, chaser = FlightController (อยู่ในกรอบร่วมแล้ว); evadeTrick = ท่าประจำลำของลำหน้า */
  start(leader, chaser, lift = 0.25, evadeTrick = 'roll') {
    this.leader = leader; this.chaser = chaser; this.lift = lift; this.evadeTrick = evadeTrick;
    // ลำหลังตามห่าง 1.5 วินาที และบินสูงกว่า 0.1 (ไม่ทับลำหน้า)
    leader.pathFn = this._path(0, 0); chaser.pathFn = this._path(1.5, 0.1);
    leader.setMode('dogfight'); chaser.setMode('dogfight');
    this.active = true; this.t = 0; this.nextLock = 3.5; this.lockAt = -1; this.prevSide = 0;
  }
  stop() {
    if (!this.active) return;
    this.leader.pathFn = this.chaser.pathFn = null;
    this.active = false;
  }
  update(dt) {
    if (!this.active) return;
    this.t += dt;
    // ล็อกเป้า -> 1 วินาทีต่อมาลำหน้าหลบด้วยท่าประจำลำ (ทุกท่าปล่อยพลุลวงกลางท่า)
    if (this.t >= this.nextLock && this.lockAt < 0) { this.lockAt = this.t; this.events.push('lock'); }
    if (this.lockAt >= 0 && this.t - this.lockAt > 1.0) {
      if (this.leader.playTrick(this.evadeTrick)) this.events.push('evade');
      // ท่ายาวกว่า (ตีลังกา/คอบร้า) -> รอนานขึ้นก่อนล็อกครั้งถัดไป
      this.lockAt = -1; this.nextLock = this.t + (TRICKS[this.evadeTrick]?.dur ?? 1.6) + 4 + Math.random() * 3;
    }
    // เสียงเฉียดผ่านเมื่อลำหน้าตัดผ่านจุดกึ่งกลาง
    const side = Math.sign(Math.sin(this.leader.modeT * 0.55));
    if (this.prevSide && side !== this.prevSide) this.events.push('flyby');
    this.prevSide = side;
  }
}
