// ===================================================================
//  ตัวรวมเอฟเฟกต์ของเครื่องบินหนึ่งลำ (ใช้ร่วมกันทั้ง index.html และ preview.html)
//  - เส้นไอน้ำปลายปีก  - พลุลวง + ควัน  - เสียงตามเหตุการณ์จาก FlightController
//  parent = กลุ่มที่เป็นพิกัดการ์ด (anchor.group ใน AR, scene ใน preview)
// ===================================================================
import * as THREE from 'three';
import { makePuffs, makeFlares, TRICKS } from './effects.js';

export function createJetFx(parent, flight, jet, sound) {
  const puffs = makePuffs(420);
  const flares = makeFlares(40);
  parent.add(puffs, flares);
  const k = (jet.scale ?? 0.85) / 0.85;              // ตำแหน่งใน jets.js คิดที่ scale 0.85
  const w = jet.wingtip ?? [0.28, -0.18, 0];
  const tipsLocal = [new THREE.Vector3(w[0] * k, w[1] * k, w[2] * k), new THREE.Vector3(-w[0] * k, w[1] * k, w[2] * k)];
  const nz = jet.nozzles ?? [[0, -0.38, -0.02, 0.02]];
  const tailY = nz.reduce((a, n) => a + n[1], 0) / nz.length, tailZ = nz.reduce((a, n) => a + n[2], 0) / nz.length;
  const flareLocal = new THREE.Vector3(0, (tailY + 0.06) * k, (tailZ - 0.035) * k);   // ใต้ท้องเครื่อง ใกล้หาง

  // ---- กรวยไอน้ำ (vapor cone): กรวยขาวโปร่งครอบกลางลำ ปากกรวยบานไปทางหาง ----
  const coneLen = 0.3 * k, coneR = 0.24 * k;
  const coneGeo = new THREE.ConeGeometry(coneR, coneLen, 40, 1, true);
  coneGeo.translate(0, -coneLen / 2 + 0.06 * k, 0);      // ยอดกรวยอยู่หน้ากลางลำเล็กน้อย บานไปทางหาง
  const coneMat = new THREE.ShaderMaterial({
    uniforms: { uOp: { value: 0 }, uTime: { value: 0 }, uLen: { value: coneLen }, uTop: { value: 0.06 * k } },
    vertexShader: `varying float vT; varying vec3 vN; varying vec3 vV; uniform float uLen; uniform float uTop;
      void main(){ vT = clamp((uTop - position.y) / uLen, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vT; varying vec3 vN; varying vec3 vV; uniform float uOp; uniform float uTime;
      void main(){ float rim = 1.0 - abs(dot(vN, vV));          // ขอบกรวยเห็นชัดกว่าตรงกลาง
        float band = smoothstep(0.15, 0.75, vT) * (1.0 - smoothstep(0.85, 1.0, vT));
        float n = 0.75 + 0.25 * sin(vT * 40.0 - uTime * 30.0);
        float a = uOp * band * (0.5 + 0.5 * rim) * n;
        gl_FragColor = vec4(vec3(1.0), min(1.0, a * 1.25)); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const vaporCone = new THREE.Mesh(coneGeo, coneMat);
  vaporCone.visible = false;
  flight.root.add(vaporCone);

  // ---- วงคลื่นกระแทก (shockwave): วงแหวนขยายออกจากจุดทะลุความเร็วเสียง ----
  const rings = [0, 0.12].map((delay) => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64),
      new THREE.MeshBasicMaterial({ color: 0xdfefff, transparent: true, opacity: 0, depthWrite: false,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.visible = false; m.userData = { delay, age: 99 };
    parent.add(m); return m;
  });
  const flashS = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffffff, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending, map: puffs.children[0].material.map }));
  flashS.visible = false; parent.add(flashS);
  let flashAge = 99;
  function shockwave(posInFlightParent, dirInFlightParent) {
    // ตำแหน่งจาก FlightController อยู่ในพิกัดพ่อของ pivot -> แปลงเป็นพิกัด parent ของเอฟเฟกต์
    const fp = flight.pivot.parent;
    const wp = fp.localToWorld(posInFlightParent.clone());
    const wd = fp.localToWorld(posInFlightParent.clone().add(dirInFlightParent)).sub(fp.localToWorld(posInFlightParent.clone()));
    const lp = parent.worldToLocal(wp.clone());
    const la = parent.worldToLocal(wp.clone().add(wd));
    for (const r of rings) { r.position.copy(lp); r.lookAt(parent.localToWorld(la.clone())); r.userData.age = -r.userData.delay; r.visible = true; }
    flashS.position.copy(lp); flashAge = 0; flashS.visible = true;
  }

  const prevTips = [null, null];
  const prevPos = new THREE.Vector3(); let havePrev = false;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

  // จุดในพิกัดเครื่องบิน (bankG) -> พิกัดของ parent
  const toParent = (local, out) => {
    flight.root.localToWorld(out.copy(local));
    return parent.worldToLocal(out);
  };
  const dirToParent = (localDir, out) => {
    const o = toParent(tmp2.set(0, 0, 0), new THREE.Vector3());
    toParent(localDir, out);
    return out.sub(o).normalize();
  };

  function fireFlares() {
    const origin = toParent(flareLocal, new THREE.Vector3());
    const back = dirToParent(new THREE.Vector3(0, -1, 0), new THREE.Vector3());
    const right = dirToParent(new THREE.Vector3(1, 0, 0), new THREE.Vector3());
    flares.userData.burst(origin, back, right, 8);
    sound?.flares(4);
  }

  /** เรียกทุกเฟรมหลัง flight.update(dt) */
  function update(dt, settings) {
    flight.root.updateWorldMatrix(true, false);
    // ---- เหตุการณ์จากท่าบิน ----
    for (const e of flight.events) {
      if (e === 'boom') { if (settings.sound) sound?.boom(); }
      else if (e === 'flares') { if (settings.flares !== false) fireFlares(); }
      else if (e === 'sonic') { if (flight.lastSonic) shockwave(flight.lastSonic.pos, flight.lastSonic.dir); if (settings.sound) sound?.sonic(); }
      else if (e === 'trick:sonic') { /* เสียงมาตอนทะลุความเร็วเสียง */ }
      else if (e.startsWith('trick:')) { if (settings.sound) sound?.whoosh(TRICKS[e.slice(6)]?.dur ?? 1.4); }
    }
    flight.events.length = 0;

    // ---- เส้นไอน้ำ: ออกตอนเลี้ยวแรง ๆ / ทำท่าพิเศษ / บินเข้า ----
    const v = flight.view;
    const pos = flight.pivot.position;
    const speed = havePrev ? pos.distanceTo(prevPos) / Math.max(dt, 1e-3) : 0;
    prevPos.copy(pos); havePrev = true;
    let strength = Math.max(0, (Math.abs(v.bank) - 0.12) * 1.6);
    if (flight.trick) strength += 0.9;
    if (flight.inIntro) strength += 0.4;
    if (speed < 0.04 && !flight.trick) strength = 0;
    strength = Math.min(1, strength);
    for (let i = 0; i < 2; i++) {
      const cur = toParent(tipsLocal[i], new THREE.Vector3());
      if (strength > 0.05 && settings.trails !== false) {
        const o = { strength: 0.55 * strength, life: 1.5, size0: 0.008, size1: 0.032, vel: new THREE.Vector3(0, 0, 0.004) };
        puffs.userData.emit(cur, o);
        if (prevTips[i]) puffs.userData.emit(tmp.copy(prevTips[i]).lerp(cur, 0.5), o);   // เติมช่องว่างให้เส้นต่อเนื่อง
      }
      prevTips[i] = cur;
    }

    // ---- พลุ + ควันพลุ ----
    flares.userData.update(dt, (p, life) => puffs.userData.emit(p, {
      strength: 0.32 * life, color: 0xb8b8b8, life: 1.6, size0: 0.01, size1: 0.05, vel: new THREE.Vector3(0, 0, 0.012),
    }));
    puffs.userData.update(dt);

    // ---- กรวยไอน้ำ + วงคลื่นกระแทก ----
    coneMat.uniforms.uOp.value = flight.sonicCone;
    coneMat.uniforms.uTime.value += dt;
    vaporCone.visible = flight.sonicCone > 0.01;
    for (const r of rings) {
      if (!r.visible) continue;
      r.userData.age += dt;
      const u = r.userData.age / 0.9;
      if (u < 0) { r.material.opacity = 0; continue; }
      if (u >= 1) { r.visible = false; continue; }
      r.scale.setScalar(0.04 + 0.5 * Math.sqrt(u));          // ขยายไปราวครึ่งการ์ด ไม่บังการ์ดทั้งใบ
      r.material.opacity = 0.7 * (1 - u) * (1 - u);
    }
    if (flashS.visible) {
      flashAge += dt; const u = flashAge / 0.25;
      if (u >= 1) flashS.visible = false;
      else { flashS.material.opacity = 1 - u; flashS.scale.setScalar(0.25 + 0.5 * u); }
    }
  }

  /** แตะเครื่องบิน -> ท่าพิเศษประจำลำ คืนชื่อท่า (หรือ null ถ้ายังทำท่าเดิมไม่จบ) */
  function trick() {
    const t = jet.trick ?? 'roll';
    return flight.playTrick(t) ? TRICKS[t].name : null;
  }

  function reset() { puffs.userData.clear(); prevTips[0] = prevTips[1] = null; havePrev = false; }

  /** เจาะกำแพงเสียง */
  function sonic() { return flight.playTrick('sonic') ? TRICKS.sonic.name : null; }

  return { update, trick, sonic, reset, fireFlares, puffs, flares, rings, flashS };
}
