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
  }

  /** แตะเครื่องบิน -> ท่าพิเศษประจำลำ คืนชื่อท่า (หรือ null ถ้ายังทำท่าเดิมไม่จบ) */
  function trick() {
    const t = jet.trick ?? 'roll';
    return flight.playTrick(t) ? TRICKS[t].name : null;
  }

  function reset() { puffs.userData.clear(); prevTips[0] = prevTips[1] = null; havePrev = false; }

  return { update, trick, reset, puffs, flares };
}
