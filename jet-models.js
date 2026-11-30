// สร้างเครื่องบินตัวแทน + จัดโมเดลให้พอดีการ์ด (ใช้ร่วมกันใน index.html และ preview.html)
import * as THREE from 'three';

// ---------- เครื่องบินตัวแทน (ใช้เมื่อยังไม่มี models/<id>.glb) ----------
// สร้างในพิกัดมาตรฐาน: แกน Y ชี้ขึ้น, หัวเครื่องชี้ไปทาง -Z
export function makePlaceholderJet(jet) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x5b6573, metalness: 0.6, roughness: 0.45 });
  const accent = new THREE.MeshStandardMaterial({ color: jet.color, metalness: 0.5, roughness: 0.4, side: THREE.DoubleSide });
  const glass = new THREE.MeshStandardMaterial({ color: 0x223344, metalness: 0.9, roughness: 0.1 });
  const flame = new THREE.MeshBasicMaterial({ color: 0xff7a1a });

  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 1.0, 20), body);
  fus.rotation.x = Math.PI / 2; g.add(fus);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.32, 20), body);
  nose.rotation.x = -Math.PI / 2; nose.position.z = -0.66; g.add(nose);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), glass);
  canopy.scale.set(0.8, 0.7, 2.0); canopy.position.set(0, 0.065, -0.38); g.add(canopy);

  // ปีกสามเหลี่ยม (วาดในระนาบ XY แล้วพลิกลงเป็นระนาบ XZ: y ของรูป = ไปข้างหน้า)
  const wingShape = new THREE.Shape([
    new THREE.Vector2(0.05, 0.18), new THREE.Vector2(0.62, -0.22),
    new THREE.Vector2(0.62, -0.32), new THREE.Vector2(0.05, -0.36),
  ]);
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.018, bevelEnabled: false });
  for (const side of [1, -1]) {
    const w = new THREE.Mesh(wingGeo, accent);
    w.rotation.x = -Math.PI / 2; w.scale.x = side; w.position.y = -0.01;
    g.add(w);
  }
  // แพนหางระดับ
  const hShape = new THREE.Shape([
    new THREE.Vector2(0.05, -0.38), new THREE.Vector2(0.3, -0.5),
    new THREE.Vector2(0.3, -0.56), new THREE.Vector2(0.05, -0.56),
  ]);
  const hGeo = new THREE.ExtrudeGeometry(hShape, { depth: 0.014, bevelEnabled: false });
  for (const side of [1, -1]) {
    const h = new THREE.Mesh(hGeo, accent);
    h.rotation.x = -Math.PI / 2; h.scale.x = side; g.add(h);
  }
  // แพนหางดิ่ง (x ของรูป = ถอยหลัง, y ของรูป = ขึ้นบน)
  const vShape = new THREE.Shape([
    new THREE.Vector2(0.22, 0.0), new THREE.Vector2(0.52, 0.0),
    new THREE.Vector2(0.55, 0.28), new THREE.Vector2(0.44, 0.28),
  ]);
  const vGeo = new THREE.ExtrudeGeometry(vShape, { depth: 0.014, bevelEnabled: false });
  const tailX = jet.tails === 2 ? [0.09, -0.09] : [0];
  for (const x of tailX) {
    const v = new THREE.Mesh(vGeo, accent);
    v.rotation.y = -Math.PI / 2; v.position.set(x, 0.03, 0);
    g.add(v);
  }
  // ไอพ่น
  const engX = jet.engines === 2 ? [0.055, -0.055] : [0];
  for (const x of engX) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 16), flame);
    f.rotation.x = Math.PI / 2;   // ปลายกรวยชี้ไปท้ายเครื่อง (+Z)
    f.position.set(x, 0, 0.62);
    f.userData.flame = true; g.add(f);
  }
  g.userData.placeholder = true;
  return g;
}

// ---------- ปรับโมเดลให้อยู่กึ่งกลางและขนาดพอดีการ์ด ----------
export function fitToCard(model, jet) {
  const holder = new THREE.Group();
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  model.position.sub(center);
  const s = (jet.scale ?? 0.85) / Math.max(size.x, size.y, size.z);
  holder.add(model);
  holder.scale.setScalar(s);
  holder.rotation.y = THREE.MathUtils.degToRad(jet.rotY ?? 0);
  // พิกัดโมเดล (Y ขึ้น, หัวไป -Z) -> พิกัดการ์ด (ระนาบ XY, Z ชี้ออกจากการ์ด, หัวชี้ขึ้นขอบบนการ์ด)
  const toCard = new THREE.Group();
  toCard.rotation.x = Math.PI / 2;
  toCard.add(holder);
  return toCard;
}

