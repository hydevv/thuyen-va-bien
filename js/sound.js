/*
 * Hiệu ứng âm thanh cho từng slide – "Dương phụ hành" (Cao Bá Quát).
 * Mọi âm thanh được tổng hợp bằng Web Audio API, không dùng file ghi âm.
 *
 * Mỗi slide khai báo hiệu ứng bằng data-sfx="tên1 tên2 ...", tự phát khi chuyển tới slide.
 * Fragment có thể khai báo data-sfx riêng; nếu không có sẽ phát tiếng chuông nhẹ.
 * Trình duyệt chỉ cho phát âm thanh sau lần bấm phím/chuột đầu tiên.
 * Phím M: tắt/bật tiếng (dự phòng, không có nút trên màn hình).
 */
(function () {
  'use strict';

  const AC = window.AudioContext || window.webkitAudioContext;
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  let ctx = null;
  let master, bus;
  let muted = false;
  let chimeIndex = 0;
  let loops = [];        // âm thanh kéo dài (mưa, tim đập) – dừng khi rời slide
  let timers = [];
  let pending = null;    // slide đang chờ phát vì âm thanh chưa được mở khoá

  /* ---------- tiện ích ---------- */
  const noiseCache = {};
  function noise(seconds, type) {
    const key = type + seconds;
    if (noiseCache[key]) return noiseCache[key];
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else d[i] = w;
    }
    noiseCache[key] = buf;
    return buf;
  }

  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  function tone(freq, t, { type = 'sine', peak = 0.1, attack = 0.01, decay = 1.2, glideTo = null, glideTime = 0.3 } = {}) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + glideTime);
    const g = ctx.createGain();
    env(g, t, peak, attack, decay);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + attack + decay + 0.1);
    return o;
  }

  function noiseHit(t, { type = 'white', seconds = 1, filter = 'bandpass', freq = 1000, freqTo = null, sweep = 0.3, q = 1, peak = 0.2, attack = 0.02, decay = 0.4 } = {}) {
    const src = ctx.createBufferSource();
    src.buffer = noise(Math.max(seconds, attack + decay + 0.1), type);
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + sweep);
    const g = ctx.createGain();
    env(g, t, peak, attack, decay);
    src.connect(f).connect(g).connect(bus);
    src.start(t);
    src.stop(t + attack + decay + 0.1);
    return { src, g };
  }

  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  /* ---------- hiệu ứng ---------- */
  const FX = {
    // Sóng vỗ vào bờ rồi rút đi
    wash(t) {
      const src = ctx.createBufferSource();
      src.buffer = noise(5, 'brown');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(300, t);
      lp.frequency.linearRampToValueAtTime(1300, t + 1.3);
      lp.frequency.linearRampToValueAtTime(350, t + 4.2);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.55, t + 1.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
      src.connect(lp).connect(g).connect(bus);
      src.start(t);
      src.stop(t + 4.6);
      noiseHit(t + 1.0, { freq: 2500, filter: 'highpass', peak: 0.05, attack: 0.3, decay: 2.2, seconds: 3 });
    },
    chimes(t) { [0, 2, 4].forEach((n, i) => FX.chime(t + 0.9 + i * 0.35, PENTA[n])); },
    chime(t, f) {
      const freq = f || PENTA[chimeIndex++ % PENTA.length];
      tone(freq, t, { peak: 0.09, decay: 1.6 });
      tone(freq * 2.76, t, { peak: 0.03, decay: 0.8 });
    },
    arp(t) { [0, 1, 2, 3, 4, 5].forEach((n, i) => FX.chime(t + 0.25 + i * 0.16, PENTA[n])); },
    harp(t) { [0, 2, 1, 3, 2, 4, 3, 5].forEach((n, i) => tone(PENTA[n] / 2, t + 0.8 + i * 0.13, { type: 'triangle', peak: 0.07, decay: 1.4 })); },
    cascade(t) { [5, 4, 3, 2, 1, 0].forEach((n, i) => FX.chime(t + 0.2 + i * 0.14, PENTA[n])); },
    // Lật trang sách + ngòi bút sột soạt
    page(t) { noiseHit(t + 0.15, { freq: 1800, freqTo: 500, sweep: 0.35, q: 0.8, peak: 0.16, attack: 0.05, decay: 0.35 }); },
    pen(t) {
      for (let i = 0; i < 14; i++) {
        const at = t + 0.6 + i * 0.09 + Math.random() * 0.04;
        noiseHit(at, { freq: 3200 + Math.random() * 1500, q: 4, peak: 0.05, attack: 0.005, decay: 0.05, seconds: 0.2 });
      }
    },
    drop(t) { tone(600, t, { peak: 0.16, attack: 0.005, decay: 0.18, glideTo: 1400, glideTime: 0.08 }); },
    drops(t) { [0.2, 0.55, 0.8, 1.25].forEach((d) => FX.drop(t + d)); later(1500, () => FX.chime(ctx.currentTime, PENTA[4])); },
    // Âm thanh "dâng lên" như con sóng lớn dần
    rise(t) {
      tone(196, t + 0.2, { peak: 0.08, attack: 1.2, decay: 1.4, glideTo: 784, glideTime: 2.2 });
      tone(294, t + 0.2, { type: 'triangle', peak: 0.04, attack: 1.2, decay: 1.4, glideTo: 1175, glideTime: 2.2 });
      noiseHit(t + 0.2, { freq: 300, freqTo: 2200, sweep: 2.2, q: 0.9, peak: 0.08, attack: 1.6, decay: 0.9, seconds: 3 });
    },
    // Tiếng gảy dây: dấu ngoặc kép "đóng lại"
    pluck(t) {
      tone(392, t + 0.3, { type: 'triangle', peak: 0.16, decay: 0.7 });
      tone(523.25, t + 0.62, { type: 'triangle', peak: 0.16, decay: 1.2 });
    },
    heartbeat() {
      let n = 0;
      const beat = () => {
        const t = ctx.currentTime;
        [0, 0.26].forEach((d) => tone(70, t + d, { peak: 0.38, decay: 0.16, glideTo: 45, glideTime: 0.12 }));
        if (++n >= 9) return;
        const id = setTimeout(beat, 1000);
        loops.push({ stop: () => clearTimeout(id) });
      };
      beat();
    },
    // Sấm: gọi từ bộ vẽ cảnh đúng lúc tia chớp loé (tiếng nổ trễ một chút như ngoài đời)
    thunder(t) {
      const d = 0.15 + Math.random() * 0.35;
      noiseHit(t + d, { filter: 'highpass', freq: 1500, peak: 0.22, attack: 0.01, decay: 0.2, seconds: 0.3 });
      const rumble = (at, peak, dec) => noiseHit(at, { type: 'brown', filter: 'lowpass', freq: 280, q: 0.5, peak, attack: 0.12, decay: dec, seconds: dec + 0.5 });
      rumble(t + d + 0.05, 0.85, 3.2);
      rumble(t + d + 0.7 + Math.random() * 0.4, 0.45, 2.4);
      rumble(t + d + 1.5 + Math.random() * 0.5, 0.3, 2.0);
    },
    // Sấm xa, nhỏ (thẻ "Giông bão trong lòng")
    rumble(t) {
      noiseHit(t, { type: 'brown', filter: 'lowpass', freq: 220, q: 0.5, peak: 0.5, attack: 0.3, decay: 2.6, seconds: 3.2 });
    },
    // Nhịp trầm như tim thắt lại (thẻ "Lo âu")
    pulse(t) { [0, 0.24].forEach((d) => tone(66, t + d, { peak: 0.3, decay: 0.16, glideTo: 44, glideTime: 0.12 })); },
    // Sóng dâng theo con thuyền leo lên đỉnh, chạm đỉnh thì ngân chuông
    swell(t) {
      noiseHit(t + 0.1, { type: 'brown', filter: 'lowpass', freq: 250, freqTo: 1400, sweep: 2.3, q: 0.7, peak: 0.4, attack: 2.2, decay: 1.2, seconds: 3.8 });
      tone(196, t + 0.2, { peak: 0.05, attack: 2.0, decay: 0.8, glideTo: 392, glideTime: 2.2 });
      FX.bell(t + 2.45);
    },
    bell(t) {
      [523.25, 1046.5, 1568].forEach((f, i) => tone(f, t, { peak: [0.11, 0.04, 0.02][i], attack: 0.005, decay: [2.6, 1.6, 1.0][i] }));
    },
    // Gỗ thuyền kẽo kẹt
    creak(t) {
      [0.4, 2.2].forEach((d) => {
        const at = t + d;
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(140, at); o.frequency.exponentialRampToValueAtTime(92, at + 0.6);
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 5;
        const g = ctx.createGain(); env(g, at, 0.05, 0.15, 0.5);
        o.connect(f).connect(g).connect(bus);
        o.start(at); o.stop(at + 0.8);
      });
    },
    pop(t) { tone(660, t, { type: 'triangle', peak: 0.12, attack: 0.005, decay: 0.18, glideTo: 990, glideTime: 0.08 }); },
    correct(t) { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, t + i * 0.09, { type: 'triangle', peak: 0.1, decay: 0.9 })); },
    wrong(t) { [0, 0.16].forEach((d) => tone(180, t + d, { type: 'square', peak: 0.04, attack: 0.01, decay: 0.2, glideTo: 140, glideTime: 0.15 })); },
    // Vỗ tay: nhiều tiếng vỗ ngắn ngẫu nhiên, to dần rồi nhỏ dần
    applause(t) {
      for (let i = 0; i < 140; i++) {
        const at = t + 0.6 + Math.random() * 3.6;
        const env2 = Math.sin(Math.PI * clamp01((at - t - 0.6) / 3.6));
        noiseHit(at, { freq: 1100 + Math.random() * 1800, q: 1.4, peak: 0.07 * env2 + 0.01, attack: 0.002, decay: 0.05 + Math.random() * 0.04, seconds: 0.2 });
      }
    },
    rain(t) {
      const src = ctx.createBufferSource();
      src.buffer = noise(4, 'white');
      src.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.1, t + 1.5);
      g.gain.setTargetAtTime(0.06, t + 4, 2);
      src.connect(hp).connect(lp).connect(g).connect(bus);
      src.start(t);
      loops.push({ stop: () => { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0.0001, n, 0.25); try { src.stop(n + 1); } catch (e) { /* đã dừng */ } } });
    },
    // Gió bão hú liên tục (dừng khi rời slide)
    gale(t) {
      const src = ctx.createBufferSource();
      src.buffer = noise(4, 'white'); src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.6; bp.frequency.value = 520;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.17;
      const lg = ctx.createGain(); lg.gain.value = 260;
      lfo.connect(lg).connect(bp.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 2);
      src.connect(bp).connect(g).connect(bus);
      src.start(t); lfo.start(t);
      loops.push({ stop: () => { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0.0001, n, 0.3); try { src.stop(n + 1.2); lfo.stop(n + 1.2); } catch (e) { /* đã dừng */ } } });
    },
    wind(t) {
      noiseHit(t + 0.1, { freq: 400, freqTo: 950, sweep: 1.6, q: 0.9, peak: 0.14, attack: 1.2, decay: 2.2, seconds: 4 });
    },
    // Hợp âm ấm (Đô trưởng thêm 9)
    pad(t) {
      [261.63, 329.63, 392.0, 587.33].forEach((f, i) => {
        [-3, 3].forEach((cents) => {
          const o = tone(f, t + 0.2 + i * 0.05, { peak: 0.035, attack: 1.0, decay: 3.2 });
          o.detune.value = cents;
        });
      });
    },
    gull(t) {
      const o = tone(1500, t, { type: 'triangle', peak: 0.05, attack: 0.03, decay: 0.45, glideTo: 950, glideTime: 0.4 });
      const vib = ctx.createOscillator(); vib.frequency.value = 18;
      const vg = ctx.createGain(); vg.gain.value = 40;
      vib.connect(vg).connect(o.frequency); vib.start(t); vib.stop(t + 0.6);
    },
    gulls(t) { [0.5, 1.0, 2.1].forEach((d) => FX.gull(t + d)); },

    /* ----- Âm sắc phương Đông / phương Tây cho bài "Dương phụ hành" ----- */
    // Một nốt dây gảy: dao động tam giác tắt nhanh + bội âm, có thể luyến (bend) như đàn bầu
    string(t, f, { peak = 0.12, decay = 1.6, bend = 0, bendAt = 0.25 } = {}) {
      const o = tone(f, t, { type: 'triangle', peak, attack: 0.004, decay });
      tone(f * 2, t, { peak: peak * 0.25, attack: 0.004, decay: decay * 0.5 });
      if (bend) {
        o.frequency.setValueAtTime(f, t + bendAt);
        o.frequency.exponentialRampToValueAtTime(f * Math.pow(2, bend / 12), t + bendAt + 0.35);
      }
    },
    // Đàn tranh: lướt ngón trên âm giai ngũ cung rồi ngân một nốt
    zither(t) {
      const sc = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
      sc.forEach((f, i) => FX.string(t + 0.5 + i * 0.07, f, { peak: 0.06, decay: 1.4 }));
      FX.string(t + 1.3, 440, { peak: 0.1, decay: 2.4, bend: 2, bendAt: 0.5 });
    },
    // Hộp nhạc phương Tây: câu nhạc nhịp ba (thiếu phụ Tây dương)
    musicbox(t) {
      const notes = [[659.25, 0], [783.99, 0.28], [1046.5, 0.56], [987.77, 0.98], [783.99, 1.26], [880, 1.54], [783.99, 2.1], [659.25, 2.38], [523.25, 2.66]];
      notes.forEach(([f, d]) => {
        tone(f, t + 0.4 + d, { peak: 0.06, attack: 0.002, decay: 0.9 });
        tone(f * 3, t + 0.4 + d, { peak: 0.012, attack: 0.002, decay: 0.3 });
      });
    },
    // Đàn bầu: vài nốt ngũ cung buồn, luyến xuống (nỗi biệt li)
    monochord(t) {
      [[392.0, 0.6, -2], [349.23, 2.2, 0], [311.13, 3.4, -1], [261.63, 4.9, -2]].forEach(([f, d, b]) => {
        const o = tone(f, t + d, { peak: 0.085, attack: 0.03, decay: 2.2 });
        const vib = ctx.createOscillator(); vib.frequency.value = 5.2;
        const vg = ctx.createGain(); vg.gain.value = f * 0.008;
        vib.connect(vg).connect(o.frequency); vib.start(t + d); vib.stop(t + d + 2.4);
        if (b) { o.frequency.setValueAtTime(f, t + d + 0.5); o.frequency.exponentialRampToValueAtTime(f * Math.pow(2, b / 12), t + d + 1.2); }
      });
    },
    // Gió bể ban đêm: rít nhẹ, kéo dài (dừng khi rời slide)
    seawind(t) {
      const src = ctx.createBufferSource();
      src.buffer = noise(4, 'white'); src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1; bp.frequency.value = 650;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.12;
      const lg = ctx.createGain(); lg.gain.value = 300;
      lfo.connect(lg).connect(bp.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 2.5);
      src.connect(bp).connect(g).connect(bus);
      src.start(t); lfo.start(t);
      loops.push({ stop: () => { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0.0001, n, 0.3); try { src.stop(n + 1.2); lfo.stop(n + 1.2); } catch (e) { /* đã dừng */ } } });
    },
    // Mưa bụi, sương đêm: rất nhỏ
    drizzle(t) {
      const src = ctx.createBufferSource();
      src.buffer = noise(4, 'white'); src.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.025, t + 2);
      src.connect(hp).connect(g).connect(bus);
      src.start(t);
      loops.push({ stop: () => { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0.0001, n, 0.25); try { src.stop(n + 1); } catch (e) { /* đã dừng */ } } });
    },
    // Tì bà: vê (tremolo) rồi gảy hợp âm (Tỳ bà hành)
    pipa(t) {
      for (let i = 0; i < 10; i++) FX.string(t + 0.5 + i * 0.06, 440, { peak: 0.035 + i * 0.002, decay: 0.25 });
      [293.66, 440, 587.33].forEach((f, i) => FX.string(t + 1.2 + i * 0.03, f, { peak: 0.08, decay: 1.8 }));
    },
    // Đóng dấu triện: tiếng "cộp" trầm rồi một nốt gảy, khớp lúc con dấu hiện ra (1,5 giây sau khi vào slide)
    seal(t) {
      const at = t + 1.5;
      tone(150, at, { peak: 0.3, attack: 0.003, decay: 0.16, glideTo: 70, glideTime: 0.1 });
      noiseHit(at, { type: 'brown', filter: 'lowpass', freq: 500, peak: 0.25, attack: 0.003, decay: 0.12, seconds: 0.3 });
      FX.string(at + 0.12, 523.25, { peak: 0.08, decay: 1.4 });
    },
    // Chuông chùa xa: trầm, ngân dài
    nightbell(t) {
      [[110, 0.12, 5], [220.5, 0.05, 3.5], [331, 0.03, 2.2], [497, 0.015, 1.4]].forEach(([f, p, d]) => tone(f, t + 0.3, { peak: p, attack: 0.01, decay: d }));
    }
  };

  /* ---------- điều khiển ---------- */
  function init() {
    if (ctx) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.85;
    master.connect(ctx.destination);
    bus = ctx.createGain();
    bus.gain.value = 0.9;
    bus.connect(master);
  }

  function stopAll() {
    loops.forEach((l) => l.stop());
    loops = [];
    timers.forEach(clearTimeout);
    timers = [];
  }

  function playList(list) {
    if (!ctx || ctx.state !== 'running' || muted || !list) return;
    const t = ctx.currentTime + 0.05;
    list.split(/\s+/).forEach((name) => { if (FX[name]) FX[name](t); });
  }

  function enterSlide(slide) {
    stopAll();
    if (!slide) return;
    if (!ctx || ctx.state !== 'running') { pending = slide; return; }
    setTimeout(() => { if (window.Reveal && Reveal.getCurrentSlide() === slide) playList(slide.dataset.sfx); }, 350);
  }

  function unlock() {
    init();
    const resumed = ctx.state === 'suspended' ? ctx.resume() : Promise.resolve();
    resumed.then(() => {
      // Nếu lần bấm đầu tiên cũng làm chuyển slide thì slide mới sẽ tự phát; chỉ phát slide chờ nếu vẫn đang ở đó.
      setTimeout(() => {
        if (pending && window.Reveal && Reveal.getCurrentSlide() === pending) playList(pending.dataset.sfx);
        pending = null;
      }, 120);
    });
  }

  function setMuted(v) {
    muted = v;
    if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.1);
    if (muted) stopAll();
  }

  const first = () => {
    unlock();
    window.removeEventListener('keydown', first, true);
    window.removeEventListener('pointerdown', first, true);
  };
  window.addEventListener('keydown', first, true);
  window.addEventListener('pointerdown', first, true);
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey) setMuted(!muted);
  });

  window.SeaSound = {
    attach(Reveal) {
      Reveal.on('ready', (e) => enterSlide(e.currentSlide));
      Reveal.on('slidechanged', (e) => enterSlide(e.currentSlide));
      // Chỉ fragment nào khai báo data-sfx mới có tiếng (bỏ tiếng chuông mặc định cho mọi ý)
      Reveal.on('fragmentshown', (e) => {
        const f = e.fragment;
        if (f && f.dataset.sfx) playList(f.dataset.sfx);
      });
    },
    play: playList,
    thunder() { playList('thunder'); },
    setMuted
  };
})();
