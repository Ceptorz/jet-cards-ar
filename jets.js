// ===================================================================
//  รายการการ์ด/เครื่องบิน — ไฟล์นี้ไฟล์เดียวใช้ร่วมกันทั้ง index.html และ compile.html
//  ⚠️ ลำดับในรายการ = ลำดับ target ใน targets.mind
//     ถ้าเพิ่ม/ลบ/สลับลำดับ ต้องเปิด compile.html สร้าง targets.mind ใหม่ทุกครั้ง
//
//  id      : ชื่อไฟล์  -> targets/<id>.jpg (ภาพ marker)  และ models/<id>.glb (โมเดล 3D)
//  rotY    : หมุนโมเดลรอบแกนตั้ง (องศา) ใช้แก้กรณีโมเดลหันหัวผิดทาง เช่น 90, 180, -90
//  scale   : ขนาดเทียบความกว้างการ์ด (1 = กว้างเท่าการ์ด) ค่าเริ่มต้น 0.85
//  lift    : ความสูงที่ลอยเหนือการ์ด (หน่วยเดียวกับความกว้างการ์ด) ค่าเริ่มต้น 0.25
//  nozzles : ตำแหน่งหัวฉีด [x, y, z, รัศมี] ในพิกัดการ์ด (คำนวณจากโมเดลใน models/) ใช้วางไฟไอพ่น
//  wingtip : ปลายปีกขวา [x, y, z] ในพิกัดการ์ด (ปีกซ้ายใช้ -x) สำหรับเส้นไอน้ำ
//  trick   : ท่าพิเศษเมื่อแตะเครื่องบิน 'roll' = ควงสว่าน, 'loop' = ตีลังกา, 'cobra' = คอบร้า
//  credit  : เครดิตโมเดล 3D (ผู้สร้าง/สัญญาอนุญาต/ลิงก์ต้นฉบับ) อ่านจากข้อมูลในไฟล์ .glb
//  color, engines, tails : ใช้กับ "เครื่องบินตัวแทน" ตอนที่ยังไม่มีไฟล์ .glb เท่านั้น
// ===================================================================
export const JETS = [
  { id: 'f14',     name: 'F-14 Tomcat',          role: 'Fourth Generation Fighter',     speed: 'Mach 2.34', range: '2,900 km', ceiling: '18,300 m', color: 0xc0392b, engines: 2, tails: 2, rotY: 90,
    nozzles: [[-0.061, -0.379, -0.019, 0.022], [0.061, -0.379, -0.019, 0.022]],
    wingtip: [0.42, -0.178, 0.015], trick: 'loop',
    credit: { title: "F-14 Tomcat - Fighter Jet - Free", author: "bohmerang", authorUrl: "https://sketchfab.com/bohmerang", license: "CC BY-NC-SA 4.0", licenseUrl: "http://creativecommons.org/licenses/by-nc-sa/4.0/", source: "https://sketchfab.com/3d-models/f-14-tomcat-fighter-jet-free-497f77c311b5411d9b567d8707a81c33" } },
  { id: 'f15e',    name: 'F-15E Strike Eagle',   role: '4.5 Generation Strike Fighter', speed: 'Mach 2.5',  range: '3,800 km', ceiling: '18,300 m', color: 0xd4a017, engines: 2, tails: 2, rotY: 90,
    nozzles: [[-0.025, -0.358, -0.027, 0.021], [0.025, -0.358, -0.027, 0.021]],
    wingtip: [0.281, -0.181, -0.016], trick: 'roll',
    credit: { title: "F-15E Strike Eagle - Fighter Jet - Free", author: "bohmerang", authorUrl: "https://sketchfab.com/bohmerang", license: "CC BY-NC-SA 4.0", licenseUrl: "http://creativecommons.org/licenses/by-nc-sa/4.0/", source: "https://sketchfab.com/3d-models/f-15e-strike-eagle-fighter-jet-free-fff7d75490474e9b964d90cc031c8d01" } },
  { id: 'f16',     name: 'F-16 Fighting Falcon', role: 'Multi-role Fighter',            speed: 'Mach 2.0',  range: '4,200 km', ceiling: '18,000 m', color: 0x2e6fd8, engines: 1, tails: 1, rotY: 90,
    nozzles: [[-0, -0.387, -0.037, 0.035]],
    wingtip: [0.257, -0.15, -0.036], trick: 'roll',
    credit: { title: "F-16 Fighting Falcon - Fighter Jet - Free", author: "bohmerang", authorUrl: "https://sketchfab.com/bohmerang", license: "CC BY-NC-SA 4.0", licenseUrl: "http://creativecommons.org/licenses/by-nc-sa/4.0/", source: "https://sketchfab.com/3d-models/f-16-fighting-falcon-fighter-jet-free-f0b00989e5634764848ef2c235c64db5" } },
  { id: 'f22',     name: 'F-22 Raptor',          role: 'Fifth Generation Stealth Fighter', speed: 'Mach 2.25', range: '3,000 km', ceiling: '20,000 m', color: 0xb03030, engines: 2, tails: 2, rotY: 90,
    nozzles: [[-0.065, -0.388, -0.022, 0.02], [0.065, -0.388, -0.022, 0.02]],
    wingtip: [0.303, -0.163, -0.029], trick: 'cobra',
    credit: { title: "F-22 Raptor - Fighter Jet - Free", author: "bohmerang", authorUrl: "https://sketchfab.com/bohmerang", license: "CC BY-NC-SA 4.0", licenseUrl: "http://creativecommons.org/licenses/by-nc-sa/4.0/", source: "https://sketchfab.com/3d-models/f-22-raptor-fighter-jet-free-508de5c48845456bb033fb267ebe1d1e" } },
  { id: 'f35',     name: 'F-35 Lightning II',    role: '5th Generation Stealth Fighter', speed: 'Mach 1.6', range: '1,380 km', ceiling: '18,000 m', color: 0x8e44ad, engines: 1, tails: 2, rotY: 90,
    nozzles: [[-0, -0.337, -0.01, 0.023]],
    wingtip: [0.352, -0.169, -0.002], trick: 'roll',
    credit: { title: "F-35 Lightning II - Fighter Jet - Free", author: "bohmerang", authorUrl: "https://sketchfab.com/bohmerang", license: "CC BY-NC-SA 4.0", licenseUrl: "http://creativecommons.org/licenses/by-nc-sa/4.0/", source: "https://sketchfab.com/3d-models/f-35-lightning-ii-fighter-jet-free-b1ab1c0090e34b0fbfe667e706023e6d" } },
  { id: 'gripen',  name: 'Saab JAS 39 Gripen',   role: 'Multi-role Fighter',            speed: 'Mach 2.0',  range: '3,700 km', ceiling: '16,800 m', color: 0xe0b000, engines: 1, tails: 1, rotY: 90,
    nozzles: [[-0, -0.421, -0.017, 0.026]],
    wingtip: [0.235, -0.229, -0.03], trick: 'roll',
    credit: { title: "Saab JAS 39 Gripen - Fighter Jet - Free", author: "bohmerang", authorUrl: "https://sketchfab.com/bohmerang", license: "CC BY-NC-SA 4.0", licenseUrl: "http://creativecommons.org/licenses/by-nc-sa/4.0/", source: "https://sketchfab.com/3d-models/saab-jas-39-gripen-fighter-jet-free-03d4f4f0f7e94f469299ba7db4c707c4" } },
  { id: 'su35',    name: 'Sukhoi Su-35',         role: 'Super Flanker',                 speed: 'Mach 2.25', range: '3,600 km', ceiling: '18,000 m', color: 0x2f80ed, engines: 2, tails: 2, rotY: 90,
    nozzles: [[-0.042, -0.348, -0.03, 0.017], [0.042, -0.348, -0.03, 0.017]],
    wingtip: [0.283, -0.183, -0.016], trick: 'cobra',
    credit: { title: "Sukhoi Su-35 - Fighter Jet - Free", author: "bohmerang", authorUrl: "https://sketchfab.com/bohmerang", license: "CC BY-NC-SA 4.0", licenseUrl: "http://creativecommons.org/licenses/by-nc-sa/4.0/", source: "https://sketchfab.com/3d-models/sukhoi-su-35-fighter-jet-free-3213a404e5cb4fb68f778b9acae5109c" } },
  { id: 'su57',    name: 'Sukhoi Su-57 Felon',   role: 'Stealth Air Superiority',       speed: 'Mach 2.0',  range: '5,500 km', ceiling: '20,000 m', color: 0x1f6fd1, engines: 2, tails: 2, rotY: 90,
    nozzles: [[-0.064, -0.368, 0.001, 0.018], [0.064, -0.368, 0.001, 0.018]],
    wingtip: [0.307, -0.209, 0.002], trick: 'cobra',
    credit: { title: "Sukhoi Su-57 Felon - Fighter Jet - Free", author: "bohmerang", authorUrl: "https://sketchfab.com/bohmerang", license: "CC BY-NC-SA 4.0", licenseUrl: "http://creativecommons.org/licenses/by-nc-sa/4.0/", source: "https://sketchfab.com/3d-models/sukhoi-su-57-felon-fighter-jet-free-59995d6f34ba4bb7990195be3a745fc5" } },
  { id: 'su75',    name: 'Sukhoi Su-75 Checkmate', role: 'Next Gen Stealth Fighter',    speed: 'Mach 1.8',  range: '3,000 km', ceiling: '20,000 m', color: 0x2a7de1, engines: 1, tails: 2, rotY: 180,
    nozzles: [[0, -0.355, 0.008, 0.031]],
    wingtip: [0.287, -0.175, 0.007], trick: 'loop',
    credit: { title: "Sukhoi Su-75", author: "42manako", authorUrl: "https://sketchfab.com/42manako", license: "CC BY 4.0", licenseUrl: "http://creativecommons.org/licenses/by/4.0/", source: "https://sketchfab.com/3d-models/sukhoi-su-75-1c40d63ec90c491eb34da95c106a7005" } },
  { id: 'typhoon', name: 'Eurofighter Typhoon',  role: 'Multi-role Fighter',            speed: 'Mach 2.0',  range: '1,390 km', ceiling: '16,764 m', color: 0x3b6fb6, engines: 2, tails: 1, rotY: 90,
    nozzles: [[-0.02, -0.367, -0.028, 0.02], [0.02, -0.367, -0.028, 0.02]],
    wingtip: [0.283, -0.226, -0.049], trick: 'loop',
    credit: { title: "Eurofighter Typhoon - Fighter Jet - Free", author: "bohmerang", authorUrl: "https://sketchfab.com/bohmerang", license: "CC BY-NC-SA 4.0", licenseUrl: "http://creativecommons.org/licenses/by-nc-sa/4.0/", source: "https://sketchfab.com/3d-models/eurofighter-typhoon-fighter-jet-free-992bcc8987964ca09d55410330aa8579" } },
];

// สัดส่วนการ์ด (สูง/กว้าง) — การ์ดทุกใบขนาด 1672x941
export const CARD_ASPECT = 941 / 1672;

// เวอร์ชันไลบรารี (โหลดจาก CDN — มือถือต้องต่อเน็ต)
export const MINDAR_VERSION = '1.2.5';
