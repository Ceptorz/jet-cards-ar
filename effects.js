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
  group.userData.update = (dt, speedMul, fade) => {
    for (const s of items) {
      s.position.y -= s.userData.speed * speedMul * dt;
      if (s.position.y < -halfH) {                       // วนกลับไปขอบบน
        s.position.y = halfH; s.position.x = (Math.random() - 0.5) * 1.2;
      }
      // จาง ๆ ตอนเข้า/ออกขอบ
      const edge = Math.min(1, (halfH - Math.abs(s.position.y)) / 0.15, (0.75 - Math.abs(s.position.x)) / 0.15);
      s.material.opacity = Math.max(0, edge) * s.userData.maxOp * fade;
    }
  };
  return group;
}

// ---------- การบิน ----------
export const MODES = {
  show:   'โชว์',      // ลอยกลางการ์ดหมุนรอบตัว
  orbit:  'บินวน',     // บินเป็นวงรีรอบการ์ด
  figure8:'บินไปมา',   // บินเลขแปดข้ามการ์ด
};
const ease = (u) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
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
  }
  get root() { return this.bankG; }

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
  playIntro() { this.inIntro = true; this.introT = 0; }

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
    this.pivot.position.copy(s.pos);
    this.pivot.rotation.z = s.yaw;
    this.pitchG.rotation.x = s.pitch;
    this.bankG.rotation.y = s.bank;
    this.pivot.scale.setScalar(s.size);
    // แรงไอพ่น: แรงสุดตอนบินเข้า, กลาง ๆ ตอนบิน, เบาตอนโชว์
    const target = this.inIntro ? 1.0 : this.mode === 'show' ? 0.5 : 0.85;
    this.power += (target - this.power) * Math.min(1, dt * 3);
  }
}
