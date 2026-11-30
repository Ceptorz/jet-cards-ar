// ===================================================================
//  เสียงทั้งหมดสังเคราะห์ด้วย Web Audio (ไม่ใช้ไฟล์เสียง -> ไม่มีปัญหาลิขสิทธิ์ ไม่ต้องโหลดเพิ่ม)
//  เครื่องยนต์ (ดังตามแรงไอพ่น), บูม, ฟ้าร้อง, พลุลวง, เสียงลมตอนทำท่าพิเศษ
//  เบราว์เซอร์มือถือจะเปิดเสียงได้หลังผู้ใช้แตะจอเท่านั้น -> เรียก unlock() จากการกดปุ่ม
// ===================================================================
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.7;
  }

  /** เรียกจากการกดปุ่ม (เช่น "เริ่มสแกน") เพื่อเปิดระบบเสียง */
  unlock() {
    try {
      if (!this.ctx) this._build();
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { console.warn('[audio] เปิดเสียงไม่ได้', e); }
  }

  _build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    // compressor กันเสียงแตกตอนหลายเสียงดังพร้อมกัน
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);

    // บัฟเฟอร์ noise ใช้ซ้ำ (2 วินาที)
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // ---- เครื่องยนต์: เสียงลมไอพ่น (noise ผ่าน lowpass) + เสียงคำรามต่ำ (sawtooth) ----
    const roar = ctx.createBufferSource(); roar.buffer = this.noise; roar.loop = true;
    this.engFilter = ctx.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 500; this.engFilter.Q.value = 0.7;
    this.engGain = ctx.createGain(); this.engGain.gain.value = 0;
    roar.connect(this.engFilter).connect(this.engGain).connect(this.master);
    this.rumble = ctx.createOscillator(); this.rumble.type = 'sawtooth'; this.rumble.frequency.value = 50;
    const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 160;
    this.rumbleGain = ctx.createGain(); this.rumbleGain.gain.value = 0;
    this.rumble.connect(rf).connect(this.rumbleGain).connect(this.master);
    roar.start(); this.rumble.start();
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }

  /** เรียกทุกเฟรม: power 0..1, active = กำลังเห็นเครื่องบินอยู่ */
  setEngine(power, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, p = active ? power : 0;
    this.engGain.gain.setTargetAtTime(active ? 0.05 + 0.2 * p : 0, t, 0.15);
    this.engFilter.frequency.setTargetAtTime(350 + 1700 * p, t, 0.2);
    this.rumbleGain.gain.setTargetAtTime(active ? 0.03 + 0.06 * p : 0, t, 0.15);
    this.rumble.frequency.setTargetAtTime(42 + 30 * p, t, 0.3);
  }

  _noiseShot(t0, { type = 'lowpass', f0 = 1000, f1 = f0, q = 0.7, attack = 0.01, decay = 1, peak = 1, dur = decay + attack + 0.1 }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + attack + decay);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + dur);
  }

  /** เสียงบูม (เจาะกำแพงเสียง): ตูมสองจังหวะ + เสียงทุ้มสะเทือน */
  boom() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [dt, pk] of [[0, 1], [0.12, 0.7]]) {
      this._noiseShot(t + dt, { f0: 1400, f1: 90, attack: 0.008, decay: 1.4, peak: pk });
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.frequency.setValueAtTime(70, t + dt); o.frequency.exponentialRampToValueAtTime(30, t + dt + 0.6);
      g.gain.setValueAtTime(0.0001, t + dt); g.gain.exponentialRampToValueAtTime(0.9 * pk, t + dt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.7);
      o.connect(g).connect(this.master); o.start(t + dt); o.stop(t + dt + 0.8);
    }
  }

  /** ฟ้าร้อง: ดังตามหลังฟ้าแลบ (delay วินาที) เสียงครืนต่ำ ๆ */
  thunder(delay = 0.6) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    this._noiseShot(t, { f0: 500, f1: 60, attack: 0.05, decay: 0.5, peak: 0.6 });
    this._noiseShot(t + 0.15, { f0: 260, f1: 40, attack: 0.3, decay: 2.6, peak: 0.5 });
  }

  /** พลุลวง: เสียงยิง "ฟิ้ว-ป๊อก" เป็นคู่ ๆ */
  flares(n = 4) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < n; i++) {
      this._noiseShot(t + i * 0.09, { type: 'bandpass', f0: 2600, f1: 900, q: 1.2, attack: 0.005, decay: 0.22, peak: 0.35 });
    }
  }

  /** เครื่องบินเฉียดผ่าน (ดอปเพลอร์): เสียงหวีดสูงแล้วตกต่ำ + เสียงคำรามดังขึ้นแล้วจางไป */
  flyby(dur = 1.6) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.2;
    f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(1800, t + dur * 0.45);
    f.frequency.exponentialRampToValueAtTime(380, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + dur * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master); src.start(t, Math.random()); src.stop(t + dur + 0.05);
    this._noiseShot(t + dur * 0.3, { f0: 700, f1: 120, attack: 0.25, decay: dur * 0.7, peak: 0.4 });
  }

  /** เสียงล็อกเป้า: บี๊บถี่ ๆ แล้วเป็นเสียงยาว */
  lockTone() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, ctx = this.ctx;
    const beep = (t0, len, freq) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.005);
      g.gain.setValueAtTime(0.12, t0 + len - 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      o.connect(g).connect(this.master); o.start(t0); o.stop(t0 + len + 0.02);
    };
    for (let i = 0; i < 4; i++) beep(t + i * 0.13, 0.06, 1250);
    beep(t + 0.55, 0.45, 1250);
  }

  /** เจาะกำแพงเสียง: เสียงพุ่งแหลมสั้น ๆ ตามด้วยบูมคู่ */
  sonic() {
    if (!this.ctx) return;
    this.flyby(0.9);
    this.boom();
  }

  /** เสียงลมพัดผ่านตอนทำท่าพิเศษ */
  whoosh(dur = 1.4) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.5;
    f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(2200, t + dur * 0.5);
    f.frequency.exponentialRampToValueAtTime(500, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master); src.start(t); src.stop(t + dur + 0.05);
  }
}
