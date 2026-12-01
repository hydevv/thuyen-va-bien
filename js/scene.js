/*
 * Cảnh biển vẽ bằng canvas cho cả bài "Thuyền và biển" (không dùng ảnh).
 *
 * - Nền chung <canvas id="sea"> nằm sau mọi slide. Mỗi slide khai báo data-scene="tên cảnh".
 *   Khi chuyển slide, mọi thông số (màu trời, chân trời, trăng, mặt trời, sóng, con thuyền,
 *   mưa, bão) được nội suy dần: cảnh "morph" sang cảnh mới.
 * - Thuyền nổi theo chính mặt sóng: độ cao và góc nghiêng lấy từ con sóng dưới mũi và đuôi.
 * - Khung tranh nhỏ: <canvas data-mini="tên" width="..." height="...">.
 * - Thuyền chạy theo đường cong: <canvas class="flow-ride" data-path="#id-đường">.
 */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- Thông số mặc định của một cảnh ---------- */
  const BASE = {
    sky0: '#050f18', sky1: '#0b2233', sky2: '#16384a', sky3: '#2a5a6c',
    horizon: 0.72,
    moonX: 0.81, moonY: 0.23, moonR: 50, moonA: 0,
    sunX: 0.7, sunY: 0.95, sunR: 60, sunA: 0,
    stars: 0, clouds: 0.35, cloud: '#2a4557', cloudLit: '#8fa5b0', cloudSpeed: 6,
    seaFar: '#3a6b7d', seaNear: '#04121b', crest: '#9cc3cf', crestA: 0.35,
    amp: 14, wave: 300, speed: 1, sharp: 1.8, foam: 0,
    glow: '#fff4d6', glowA: 0, glowX: 0.8,
    boatX: 0.74, boatZ: 0.4, boatLen: 200, boatA: 1, boatDir: 1, lantern: 0, boatDark: 0,
    gullA: 0, gull: '#e6eef0', gullY: 0.08,
    rain: 0, storm: 0,
    shade: 0, veil: 0,
    heartA: 0, heartX: 0.1, heartY: 0.33,
    labelA: 0, pier: 0, tower: 0, flare: 0,
    morph: 1.8
  };

  const COLOR_KEYS = Object.keys(BASE).filter((k) => typeof BASE[k] === 'string');
  const NUM_KEYS = Object.keys(BASE).filter((k) => typeof BASE[k] === 'number' && k !== 'morph');

  // Chuyển cấu hình (màu dạng #hex) thành trạng thái số để nội suy.
  function toState(cfg) {
    const o = Object.assign({}, BASE, cfg);
    const s = {};
    NUM_KEYS.forEach((k) => { s[k] = o[k]; });
    COLOR_KEYS.forEach((k) => { s[k] = rgb(o[k]); });
    s.morph = o.morph;
    return s;
  }
  function blend(a, b, t) {
    const s = {};
    NUM_KEYS.forEach((k) => { s[k] = lerp(a[k], b[k], t); });
    COLOR_KEYS.forEach((k) => { s[k] = mixc(a[k], b[k], t); });
    return s;
  }

  /* ---------- Sóng theo phối cảnh ---------- */
  const ROWS = 30;
  function row(P, H, u) {
    const hy = H * P.horizon;
    const p = Math.pow(u, 1.75);
    return { y: hy + (H * 1.03 - hy) * p + 1, s: 0.05 + 0.95 * p, u };
  }
  // Độ nhô của mặt sóng tại x (px, dương là nhô lên). Ba thành phần: sóng chính nhọn đỉnh,
  // sóng dài chạy nhanh hơn, sóng lăn tăn ngược chiều.
  function lift(P, x, t, s, u) {
    const X = x / Math.max(s, 0.16);
    const k = TAU / P.wave;
    const ph = u * 7.3;
    const sp = P.speed;
    let h = 0.56 * (2 * Math.pow((Math.sin(X * k - t * sp + ph) + 1) / 2, P.sharp) - 1);
    h += 0.3 * Math.sin(X * k * 0.53 - t * sp * 0.72 + ph * 2.3);
    h += 0.14 * Math.min(1, s * 2) * (2 * Math.pow((Math.sin(X * k * 2.1 + t * sp * 1.45 + ph * 3.1) + 1) / 2, 1.4) - 1);
    return P.amp * s * h;
  }
  // Trạng thái nổi của thuyền ở độ sâu z, vị trí x.
  function float(P, H, x, z, len, t) {
    const R = row(P, H, z);
    const half = len * 0.42;
    const yb = R.y - lift(P, x - half, t, R.s, z);
    const yf = R.y - lift(P, x + half, t, R.s, z);
    const yc = R.y - lift(P, x, t, R.s, z);
    return { y: (yb + yf + 2 * yc) / 4, a: Math.atan2(yf - yb, half * 2), s: R.s };
  }

  /* ---------- Trời, trăng, mặt trời, sao, mây ---------- */
  function drawSky(ctx, P, W, H, V) {
    const hy = H * P.horizon;
    const g = ctx.createLinearGradient(0, 0, 0, hy);
    g.addColorStop(0, css(P.sky0)); g.addColorStop(0.45, css(P.sky1));
    g.addColorStop(0.8, css(P.sky2)); g.addColorStop(1, css(P.sky3));
    ctx.fillStyle = css(P.sky0);
    ctx.fillRect(V.x0, V.y0, V.x1 - V.x0, -V.y0 + 1);
    ctx.fillStyle = g;
    ctx.fillRect(V.x0, 0, V.x1 - V.x0, hy + 4);
  }

  function drawMoon(ctx, P, W, H) {
    if (P.moonA < 0.01) return;
    const x = P.moonX * W, y = P.moonY * H, r = P.moonR, A = P.moonA;
    let g = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 5);
    g.addColorStop(0, `rgba(246,237,210,${0.3 * A})`); g.addColorStop(1, 'rgba(246,237,210,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
    g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, `rgba(255,251,240,${A})`); g.addColorStop(1, `rgba(228,214,176,${A})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(170,152,112,${0.28 * A})`;
    [[0.3, -0.25, 0.2], [-0.32, 0.22, 0.14], [0.12, 0.42, 0.1], [-0.15, -0.38, 0.08]].forEach(([dx, dy, rr]) => {
      ctx.beginPath(); ctx.ellipse(x + dx * r, y + dy * r, rr * r, rr * r * 0.85, 0, 0, TAU); ctx.fill();
    });
  }

  function drawSun(ctx, P, W, H) {
    if (P.sunA < 0.01) return;
    const x = P.sunX * W, y = P.sunY * H, r = P.sunR, A = P.sunA;
    let g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 6);
    g.addColorStop(0, `rgba(255,196,120,${0.55 * A})`); g.addColorStop(0.4, `rgba(255,150,90,${0.18 * A})`);
    g.addColorStop(1, 'rgba(255,150,90,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r * 6, y - r * 6, r * 12, r * 12);
    g = ctx.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
    g.addColorStop(0, `rgba(255,250,225,${A})`); g.addColorStop(0.7, `rgba(255,205,120,${A})`);
    g.addColorStop(1, `rgba(255,160,85,${A})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }

  function drawStars(ctx, P, H, V, t, stars) {
    if (P.stars < 0.01) return;
    const hy = H * P.horizon;
    for (const s of stars) {
      const y = s.y * hy * 0.92;
      const a = P.stars * (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * s.v + s.ph))) * (1 - y / hy * 0.6);
      ctx.fillStyle = `rgba(246,240,220,${a})`;
      const x = V.x0 + s.x * (V.x1 - V.x0);
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.fill();
      if (s.r > 1.5) { ctx.fillRect(x - s.r * 3, y - 0.4, s.r * 6, 0.8); ctx.fillRect(x - 0.4, y - s.r * 3, 0.8, s.r * 6); }
    }
  }

  // Mỗi đám mây là nhiều cụm bông chồng lên nhau, phía trên được chiếu sáng.
  function drawClouds(ctx, P, H, V, t, clouds) {
    if (P.clouds < 0.01) return;
    const hy = H * P.horizon;
    const span = V.x1 - V.x0;
    for (const c of clouds) {
      const w = c.w;
      const cx = V.x0 - w + ((c.x * (span + 2 * w) + t * P.cloudSpeed * c.v) % (span + 2 * w));
      const cy = c.y * hy;
      for (const p of c.puffs) {
        const px = cx + p.dx * w, py = cy + p.dy * c.h, pr = p.r * c.h;
        const g = ctx.createRadialGradient(px, py - pr * 0.35, pr * 0.1, px, py, pr);
        g.addColorStop(0, css(P.cloudLit, 0.3 * P.clouds * c.a));
        g.addColorStop(0.5, css(P.cloud, 0.34 * P.clouds * c.a));
        g.addColorStop(1, css(P.cloud, 0));
        ctx.fillStyle = g;
        ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
    }
  }

  /* ---------- Thuyền buồm ---------- */
  // Hệ toạ độ riêng: dài 200, mũi thuyền ở bên phải, mực nước ở y = 0.
  function drawBoat(ctx, o) {
    const dark = o.dark || 0, t = o.t;
    const shade = (c, k) => css(mixc(c, [8, 18, 26], k));
    // Bọt nước quanh thân
    ctx.fillStyle = `rgba(230,240,240,${0.18 * (1 - dark * 0.5)})`;
    ctx.beginPath(); ctx.ellipse(4, 4, 104, 7, 0, 0, TAU); ctx.fill();
    // Thân
    ctx.beginPath();
    ctx.moveTo(-96, -26);
    ctx.quadraticCurveTo(0, -16, 106, -40);
    ctx.quadraticCurveTo(86, 4, 40, 17);
    ctx.quadraticCurveTo(-40, 24, -86, 8);
    ctx.quadraticCurveTo(-97, -6, -96, -26);
    ctx.closePath();
    let g = ctx.createLinearGradient(0, -30, 0, 22);
    g.addColorStop(0, shade([206, 92, 62], dark * 0.6)); g.addColorStop(1, shade([110, 36, 24], dark * 0.6));
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = `rgba(60,20,14,${0.45})`; ctx.lineWidth = 1.6;
    [-8, 2].forEach((d) => { ctx.beginPath(); ctx.moveTo(-100, -26 + 12 + d); ctx.quadraticCurveTo(0, -14 + 12 + d, 110, -40 + 22 + d); ctx.stroke(); });
    ctx.fillStyle = shade([40, 52, 60], dark * 0.4);
    ctx.fillRect(-110, 6, 230, 30);
    ctx.restore();
    ctx.strokeStyle = shade([240, 196, 122], dark * 0.55); ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-96, -26); ctx.quadraticCurveTo(0, -16, 106, -40); ctx.stroke();
    // Cột buồm, sào ngang
    ctx.strokeStyle = shade([92, 62, 44], dark * 0.5); ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(14, -22); ctx.lineTo(14, -232); ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(12, -40); ctx.lineTo(-86, -44); ctx.stroke();
    // Buồm chính (phía sau cột) và buồm mũi, phồng nhẹ theo gió
    const b = 7 * Math.sin(t * 1.3) + (o.wind || 0) * 10;
    ctx.beginPath();
    ctx.moveTo(10, -226); ctx.lineTo(10, -46);
    ctx.quadraticCurveTo(-36, -40, -84, -48);
    ctx.quadraticCurveTo(-58 - b, -132, 10, -226);
    g = ctx.createLinearGradient(10, 0, -84, 0);
    g.addColorStop(0, shade([250, 246, 236], dark * 0.55)); g.addColorStop(1, shade([200, 196, 182], dark * 0.6));
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(90,90,80,.16)'; ctx.lineWidth = 1.2;
    for (let y = -200; y < -50; y += 28) { ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(-90, y + 10); ctx.stroke(); }
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(19, -206); ctx.lineTo(100, -42); ctx.lineTo(38, -50);
    ctx.quadraticCurveTo(50 + b * 0.6, -122, 19, -206);
    g = ctx.createLinearGradient(19, 0, 100, 0);
    g.addColorStop(0, shade([214, 226, 228], dark * 0.6)); g.addColorStop(1, shade([170, 192, 198], dark * 0.6));
    ctx.fillStyle = g; ctx.fill();
    // Cờ trên đỉnh cột
    ctx.fillStyle = shade([242, 182, 90], dark * 0.35);
    ctx.beginPath(); ctx.moveTo(14, -234);
    for (let i = 0; i <= 6; i++) ctx.lineTo(14 - i * 6.5, -234 + Math.sin(t * 7 + i * 0.9) * 2.6 * (i / 6));
    for (let i = 6; i >= 0; i--) ctx.lineTo(14 - i * 6.5, -222 + Math.sin(t * 7 + i * 0.9) * 2.6 * (i / 6) - i * 0.6);
    ctx.closePath(); ctx.fill();
    // Đèn ở đuôi thuyền
    if (o.lantern > 0.01) {
      ctx.strokeStyle = shade([92, 62, 44], dark * 0.5); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-88, -28); ctx.lineTo(-88, -58); ctx.stroke();
      const fl = 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 3.7);
      g = ctx.createRadialGradient(-88, -64, 2, -88, -64, 70);
      g.addColorStop(0, `rgba(255,205,120,${0.55 * o.lantern * fl})`); g.addColorStop(1, 'rgba(255,205,120,0)');
      ctx.fillStyle = g; ctx.fillRect(-160, -136, 144, 144);
      ctx.fillStyle = `rgba(255,224,150,${o.lantern})`;
      ctx.fillRect(-93, -71, 10, 12);
    }
  }

  // Thuyền đặt lên mặt biển: tự tính độ cao, góc nghiêng, có quán tính.
  function placeBoat(ctx, P, W, H, t, st) {
    if (P.boatA < 0.01) return null;
    const x = P.boatX * W, z = clamp(P.boatZ, 0, 1), len = P.boatLen;
    const f = float(P, H, x, z, len, t);
    const k = st.dt ? 1 - Math.exp(-st.dt * 7) : 1;
    st.y = st.y == null ? f.y : lerp(st.y, f.y, k);
    st.a = st.a == null ? f.a : lerp(st.a, f.a, k);
    const sc = len / 200;
    ctx.save();
    ctx.globalAlpha = P.boatA;
    ctx.translate(x, st.y + 2 * sc);
    ctx.rotate(st.a);
    ctx.scale(sc * P.boatDir, sc);
    drawBoat(ctx, { t, dark: P.boatDark, lantern: P.lantern, wind: P.storm });
    ctx.restore();
    const px = 14 * sc * P.boatDir, py = -232 * sc, ca = Math.cos(st.a), sa = Math.sin(st.a);
    return { x, y: st.y, a: st.a, sc, top: { x: x + ca * px - sa * py, y: st.y + sa * px + ca * py } };
  }

  /* ---------- Biển: vẽ từ xa tới gần, thuyền chen vào đúng lớp sóng ---------- */
  function drawSea(ctx, P, W, H, V, t, onBoatLayer) {
    const crest = P.crest;
    const step = 7;
    const yEnd = Math.max(H + 40, V.y1 + 4);
    let boatDrawn = P.boatA < 0.01;
    const lx = P.glowX * W;
    for (let i = 0; i < ROWS; i++) {
      const u = i / (ROWS - 1);
      const R = row(P, H, u);
      const col = mixc(P.seaFar, P.seaNear, Math.pow(u, 0.7));
      const xs = [], ys = [];
      ctx.beginPath();
      ctx.moveTo(V.x0 - step, yEnd);
      for (let x = V.x0 - step; x <= V.x1 + step; x += step) {
        const y = R.y - lift(P, x, t, R.s, u);
        xs.push(x); ys.push(y); ctx.lineTo(x, y);
      }
      ctx.lineTo(V.x1 + step, yEnd);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, R.y - P.amp * R.s, 0, R.y + 34 * R.s + 6);
      g.addColorStop(0, css(mixc(col, crest, 0.16 + 0.12 * (1 - u))));
      g.addColorStop(1, css(col));
      ctx.fillStyle = g;
      ctx.fill();
      // Ánh sáng chỉ đọng trên phần đỉnh sóng (không vẽ cả đường để khỏi thành lưới)
      if (u > 0.1 && i % 2 === 0) {
        ctx.strokeStyle = css(crest, P.crestA * (0.2 + 0.8 * u));
        ctx.lineWidth = 0.6 + 1.4 * R.s;
        ctx.beginPath();
        const top = R.y - P.amp * R.s * 0.18;
        for (let j = 1; j < xs.length; j++) {
          if (ys[j] < top && ys[j - 1] < top) { ctx.moveTo(xs[j - 1], ys[j - 1]); ctx.lineTo(xs[j], ys[j]); }
        }
        ctx.stroke();
      }
      // Bọt trắng trên đỉnh sóng khi biển động
      if (P.foam > 0.02 && u > 0.2) {
        ctx.strokeStyle = `rgba(232,240,242,${P.foam * 0.7 * u})`;
        ctx.lineWidth = 1 + 3 * R.s;
        ctx.beginPath();
        const thr = R.y - P.amp * R.s * 0.42;
        for (let j = 1; j < xs.length; j++) {
          if (ys[j] < thr && ys[j - 1] < thr) { ctx.moveTo(xs[j - 1], ys[j - 1]); ctx.lineTo(xs[j], ys[j]); }
        }
        ctx.stroke();
      }
      // Vệt sáng trăng / mặt trời lấp lánh trên mặt nước
      if (P.glowA > 0.01 && u > 0.01) {
        for (let j = 0; j < 3; j++) {
          const ox = Math.sin(t * 0.9 + i * 3.3 + j * 5.1) * (10 + 190 * R.s) * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + j)));
          const fl = (Math.sin(t * 3.2 + i * 1.9 + j * 2.7) * Math.sin(t * 1.3 + i * 0.7 + j) + 1) / 2;
          const w = (5 + 110 * R.s) * fl;
          const y = R.y - lift(P, lx + ox, t, R.s, u) + 1 + 3 * R.s;
          ctx.fillStyle = css(P.glow, P.glowA * fl * (0.95 - 0.45 * u));
          ctx.fillRect(lx + ox - w / 2, y, w, 1 + 2.4 * R.s);
        }
      }
      const nextU = (i + 1) / (ROWS - 1);
      if (!boatDrawn && nextU > P.boatZ) { onBoatLayer(); boatDrawn = true; }
    }
    if (!boatDrawn) onBoatLayer();
  }

  /* ---------- Hải âu ---------- */
  function drawGulls(ctx, P, H, V, t, gulls) {
    if (P.gullA < 0.01) return;
    const span = V.x1 - V.x0 + 160;
    ctx.strokeStyle = css(P.gull, P.gullA);
    ctx.lineCap = 'round';
    for (const g of gulls) {
      const x = V.x0 - 80 + ((g.x * span + t * g.v) % span);
      const y = H * P.gullY + g.y * H * 0.2 + Math.sin(t * 0.6 + g.ph) * 9;
      const glide = Math.sin(t * 0.35 + g.ph) > 0.55;
      const f = glide ? 0.15 : Math.sin(t * 7.5 + g.ph * 3);
      const s = g.s;
      ctx.lineWidth = Math.max(1.2, s * 0.13);
      ctx.beginPath();
      ctx.moveTo(x - s, y - f * s * 0.45);
      ctx.quadraticCurveTo(x - s * 0.45, y - s * 0.32 - f * s * 0.12, x, y);
      ctx.quadraticCurveTo(x + s * 0.45, y - s * 0.32 - f * s * 0.12, x + s, y - f * s * 0.45);
      ctx.stroke();
    }
  }

  /* ---------- Mưa và chớp ---------- */
  function drawRain(ctx, P, H, V, dt, drops) {
    if (P.rain < 0.01) return;
    const n = Math.floor(drops.length * P.rain);
    const span = V.x1 - V.x0 + 300;
    ctx.strokeStyle = `rgba(200,220,235,${0.22 + 0.2 * P.rain})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const d = drops[i];
      d.y += d.v * dt * 60; d.x -= d.v * dt * 60 * 0.3;
      if (d.y > V.y1 + 20) { d.y = V.y0 - 30 - Math.random() * 60; d.x = Math.random() * 3000; }
      const x = V.x0 - 50 + (((d.x % span) + span) % span);
      ctx.moveTo(x, d.y); ctx.lineTo(x - d.l * 0.3, d.y + d.l);
    }
    ctx.stroke();
  }

  function makeBolt(x0, y0, x1, y1, r) {
    let pts = [[x0, y0], [x1, y1]];
    let disp = Math.abs(y1 - y0) * 0.28;
    for (let lv = 0; lv < 6; lv++) {
      const out = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
        out.push([(ax + bx) / 2 + (r() - 0.5) * disp, (ay + by) / 2 + (r() - 0.5) * disp * 0.3], pts[i]);
      }
      pts = out; disp *= 0.55;
    }
    const branches = [];
    for (let b = 0; b < 2; b++) {
      const k = 8 + Math.floor(r() * (pts.length - 20));
      const [sx, sy] = pts[k];
      branches.push(makeBoltSimple(sx, sy, sx + (r() - 0.5) * 160, sy + 60 + r() * 90, r));
    }
    return { main: pts, branches };
  }
  function makeBoltSimple(x0, y0, x1, y1, r) {
    const pts = [[x0, y0]];
    for (let i = 1; i <= 8; i++) pts.push([lerp(x0, x1, i / 8) + (r() - 0.5) * 18, lerp(y0, y1, i / 8)]);
    return pts;
  }

  function drawBolt(ctx, bolt, a) {
    const line = (pts, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); pts.forEach((p) => ctx.lineTo(p[0], p[1])); ctx.stroke(); };
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(170,200,255,.9)'; ctx.shadowBlur = 24;
    ctx.strokeStyle = `rgba(200,220,255,${0.55 * a})`;
    line(bolt.main, 5); bolt.branches.forEach((b) => line(b, 3));
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(255,255,255,${a})`;
    line(bolt.main, 1.8); bolt.branches.forEach((b) => line(b, 1));
    ctx.restore();
  }

  /* ---------- Trái tim, sợi chỉ, nhãn chữ ---------- */
  function drawHeart(ctx, P, W, H, t, boat) {
    if (P.heartA < 0.01) return;
    const x = P.heartX * W, y = P.heartY * H;
    const tb = t % 1;
    const pulse = Math.exp(-Math.pow((tb - 0.05) / 0.06, 2)) + 0.7 * Math.exp(-Math.pow((tb - 0.31) / 0.06, 2));
    const s = 30 * (1 + 0.14 * pulse);
    if (boat) {
      const g = ctx.createLinearGradient(x, y, boat.top.x, boat.top.y);
      g.addColorStop(0, `rgba(242,182,90,${0.9 * P.heartA})`); g.addColorStop(1, `rgba(242,182,90,${0.12 * P.heartA})`);
      ctx.strokeStyle = g; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + s * 0.6, y);
      ctx.quadraticCurveTo((x + boat.top.x) / 2, Math.max(y, boat.top.y) + 30, boat.top.x, boat.top.y);
      ctx.stroke();
    }
    ctx.save();
    ctx.globalAlpha = P.heartA;
    let g = ctx.createRadialGradient(x, y, 2, x, y, s * 2.4);
    g.addColorStop(0, `rgba(224,103,76,${0.35 + 0.3 * pulse})`); g.addColorStop(1, 'rgba(224,103,76,0)');
    ctx.fillStyle = g; ctx.fillRect(x - s * 2.5, y - s * 2.5, s * 5, s * 5);
    ctx.translate(x, y); ctx.scale(s / 30, s / 30);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.bezierCurveTo(-6, -26, -36, -24, -34, -2);
    ctx.bezierCurveTo(-32, 14, -10, 24, 0, 32);
    ctx.bezierCurveTo(10, 24, 32, 14, 34, -2);
    ctx.bezierCurveTo(36, -24, 6, -26, 0, -8);
    g = ctx.createLinearGradient(-30, -24, 30, 30);
    g.addColorStop(0, '#ff8a6c'); g.addColorStop(1, '#b8392a');
    ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.ellipse(-16, -10, 7, 4, -0.6, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function bubble(ctx, text, x, y, a, color, italic) {
    ctx.font = italic ? 'italic 600 24px Lora, serif' : '600 21px "Be Vietnam Pro", sans-serif';
    const w = ctx.measureText(text).width + 30;
    ctx.fillStyle = `rgba(8,24,34,${0.82 * a})`;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - 21, w, 40, 20); ctx.fill();
    ctx.fillStyle = css(rgb(color), a);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1);
  }

  /* ---------- Hải đăng và bến gỗ ---------- */
  function drawTower(ctx, P, W, H, t) {
    if (P.tower < 0.01) return;
    const x = W * 0.86, base = H * 1.0, h = 180;
    ctx.save();
    ctx.globalAlpha = P.tower;
    // Chùm sáng quét qua lại (giả lập đèn xoay)
    const sw = Math.sin(t * 0.8);
    [[-1, Math.max(0, sw)], [1, Math.max(0, -sw)]].forEach(([dir, k]) => {
      if (k < 0.02) return;
      const g = ctx.createLinearGradient(x, 0, x + dir * 760, 0);
      g.addColorStop(0, `rgba(255,236,170,${0.3 * k})`); g.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x, base - h - 14);
      ctx.lineTo(x + dir * 760, base - h - 14 - 34 * k); ctx.lineTo(x + dir * 760, base - h - 14 + 34 * k);
      ctx.closePath(); ctx.fill();
    });
    ctx.fillStyle = '#1b2a33';
    ctx.beginPath(); ctx.ellipse(x, base + 6, 90, 30, 0, Math.PI, TAU); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 22, base - 10); ctx.lineTo(x - 13, base - h); ctx.lineTo(x + 13, base - h); ctx.lineTo(x + 22, base - 10); ctx.closePath();
    ctx.fillStyle = '#e9e4d8'; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#c8553d';
    for (let k = 0; k < 3; k++) ctx.fillRect(x - 30, base - 40 - k * 56, 60, 24);
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x + 4, base - h, 30, h);
    ctx.restore();
    ctx.fillStyle = '#2b3a44'; ctx.fillRect(x - 17, base - h - 4, 34, 6);
    const g = ctx.createRadialGradient(x, base - h - 14, 1, x, base - h - 14, 40);
    g.addColorStop(0, 'rgba(255,240,180,.95)'); g.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 40, base - h - 54, 80, 80);
    ctx.fillStyle = '#2b3a44';
    ctx.beginPath(); ctx.moveTo(x - 14, base - h - 24); ctx.lineTo(x, base - h - 40); ctx.lineTo(x + 14, base - h - 24); ctx.fill();
    ctx.restore();
  }

  function drawPier(ctx, P, W, H) {
    if (P.pier < 0.01) return;
    const y = H * (P.horizon + (1 - P.horizon) * 0.38);
    ctx.save();
    ctx.globalAlpha = P.pier;
    ctx.fillStyle = '#5b4434';
    for (let i = 0; i < 4; i++) ctx.fillRect(W * 0.04 + i * W * 0.1, y - 6, W * 0.022, H);
    const g = ctx.createLinearGradient(0, y - 18, 0, y);
    g.addColorStop(0, '#a98663'); g.addColorStop(1, '#6e523d');
    ctx.fillStyle = g; ctx.fillRect(-10, y - 18, W * 0.44, 16);
    ctx.strokeStyle = 'rgba(40,26,18,.5)'; ctx.lineWidth = 1;
    for (let x = 0; x < W * 0.44; x += 14) { ctx.beginPath(); ctx.moveTo(x, y - 18); ctx.lineTo(x, y - 2); ctx.stroke(); }
    ctx.restore();
  }

  /* ---------- Bộ vẽ một khung cảnh ---------- */
  function Renderer(W, H, seed) {
    const r = rng(seed);
    this.W = W; this.H = H; this.r = r;
    this.stars = Array.from({ length: 150 }, () => ({ x: r(), y: r(), r: r() < 0.08 ? 1.6 + r() * 0.6 : 0.5 + r() * 1.1, v: 1 + r() * 2.5, ph: r() * TAU }));
    // Mây: nhiều cụm bông lớn chồng khít nhau, giữa cao hơn hai đầu
    this.clouds = Array.from({ length: 6 }, () => {
      const c = { x: r(), y: 0.12 + r() * 0.5, w: 260 + r() * 280, h: 46 + r() * 30, v: 0.6 + r() * 0.8, a: 0.6 + r() * 0.4, puffs: [] };
      for (let i = 0; i < 18; i++) {
        const dx = (r() - 0.5) * 0.85;
        const mid = 1 - Math.abs(dx) * 2;
        c.puffs.push({ dx, dy: (r() - 0.5) * 0.3 - mid * 0.35, r: 0.45 + mid * 0.7 + r() * 0.35 });
      }
      return c;
    });
    this.gulls = Array.from({ length: 4 }, () => ({ x: r(), y: r(), s: 10 + r() * 9, v: 22 + r() * 22, ph: r() * TAU }));
    this.drops = Array.from({ length: 340 }, () => ({ x: r() * 3000, y: r() * H, l: 14 + r() * 22, v: 13 + r() * 10 }));
    this.boatSt = {};
    this.flash = 0; this.bolt = null; this.nextStrike = 1;
  }

  Renderer.prototype.render = function (ctx, P, t, dt, V, opt) {
    const { W, H } = this;
    opt = opt || {};
    drawSky(ctx, P, W, H, V);
    drawStars(ctx, P, H, V, t, this.stars);
    drawMoon(ctx, P, W, H);
    drawSun(ctx, P, W, H);
    drawClouds(ctx, P, H, V, t, this.clouds);
    // Chớp: chỉ khi trời bão
    if (P.storm > 0.55 && t > this.nextStrike) {
      const span = V.x1 - V.x0, x = V.x0 + span * (0.15 + this.r() * 0.7);
      this.bolt = makeBolt(x, H * P.horizon * 0.1, x + (this.r() - 0.5) * 160, H * P.horizon - 3, this.r);
      this.flash = 1;
      this.nextStrike = t + 4.5 + this.r() * 4.5;
      if (opt.onStrike) opt.onStrike();
    }
    const fa = this.flash > 0 ? this.flash * (this.flash > 0.78 ? 1 : this.flash > 0.62 ? 0.25 : 0.85) : 0;
    if (fa > 0) {
      ctx.fillStyle = `rgba(190,208,235,${fa * 0.32})`;
      ctx.fillRect(V.x0, V.y0, V.x1 - V.x0, H * P.horizon - V.y0);
      drawBolt(ctx, this.bolt, fa);
      this.flash = Math.max(0, this.flash - dt * 1.6);
    }
    drawGulls(ctx, P, H, V, t, this.gulls);
    let boat = null;
    this.boatSt.dt = dt;
    drawSea(ctx, P, W, H, V, t, () => {
      boat = placeBoat(ctx, P, W, H, t, this.boatSt);
      if (boat && P.lantern > 0.05) {
        const sx = boat.x - 88 * boat.sc * P.boatDir;
        for (let k = 0; k < 6; k++) {
          const fl = 0.5 + 0.5 * Math.sin(t * 4 + k * 1.9);
          ctx.fillStyle = `rgba(255,205,120,${0.32 * P.lantern * fl * (1 - k / 6) * P.boatA})`;
          const w = (14 + k * 5) * boat.sc;
          ctx.fillRect(sx - w / 2 + Math.sin(t * 2 + k) * 3 * boat.sc, boat.y + (14 + k * 9) * boat.sc, w, 2.4 * boat.sc + 0.6);
        }
      }
    });
    drawPier(ctx, P, W, H);
    drawTower(ctx, P, W, H, t);
    drawRain(ctx, P, H, V, dt, this.drops);
    drawHeart(ctx, P, W, H, Math.max(0, t - (this.heartT0 || 0)) + 0.96, boat);
    if (P.labelA > 0.01 && opt.labels) {
      opt.labels.forEach((L) => {
        if (L.boat && !boat) return;
        const x = L.boat ? boat.top.x : L.x * W, y = L.boat ? boat.top.y - 30 : L.y * H;
        bubble(ctx, L.text, x, y, P.labelA, L.color || '#eef4f1', L.italic);
      });
    }
    if (fa > 0) { ctx.fillStyle = `rgba(190,208,235,${fa * 0.1})`; ctx.fillRect(V.x0, V.y0, V.x1 - V.x0, V.y1 - V.y0); }
    if (P.shade > 0.01) { ctx.fillStyle = `rgba(7,20,30,${P.shade})`; ctx.fillRect(V.x0, V.y0, V.x1 - V.x0, V.y1 - V.y0); }
    if (P.veil > 0.01) {
      const g = ctx.createLinearGradient(0, 0, W * 0.62, 0);
      g.addColorStop(0, `rgba(7,20,30,${P.veil})`); g.addColorStop(0.75, `rgba(7,20,30,${P.veil * 0.6})`); g.addColorStop(1, 'rgba(7,20,30,0)');
      ctx.fillStyle = g; ctx.fillRect(V.x0, V.y0, W * 0.62 - V.x0, V.y1 - V.y0);
    }
    return boat;
  };

  /* ---------- Bảng màu và cảnh của từng slide ---------- */
  const NIGHT = { sky0: '#040c14', sky1: '#0a1f2e', sky2: '#143547', sky3: '#2b5a6b', seaFar: '#3b6878', seaNear: '#03101a', crest: '#9cc3cf', cloud: '#1d3446', cloudLit: '#7f97a4', glow: '#fff2d2' };
  const DUSK = { sky0: '#141f38', sky1: '#3a4566', sky2: '#b0675a', sky3: '#f0a861', seaFar: '#b0705c', seaNear: '#0b1f2c', crest: '#f2c08a', cloud: '#5a4560', cloudLit: '#f0a27a', glow: '#ffcf8a' };
  const VIOLET = { sky0: '#0d2433', sky1: '#14304a', sky2: '#3b4468', sky3: '#7a5f7d', seaFar: '#5c5a78', seaNear: '#081a26', crest: '#b9a9c9', cloud: '#2c3550', cloudLit: '#8f86a8', glow: '#f3e6ff' };
  const TEAL = { sky0: '#0b2130', sky1: '#0f2c3d', sky2: '#1c4a5a', sky3: '#3f7a84', seaFar: '#3d7480', seaNear: '#05161f', crest: '#a9d0d4', cloud: '#1f4150', cloudLit: '#86aab2', glow: '#e8f6f2' };
  const STORM = { sky0: '#020509', sky1: '#081218', sky2: '#101e27', sky3: '#22343f', seaFar: '#2a3a44', seaNear: '#02070b', crest: '#8aa0ac', cloud: '#121d25', cloudLit: '#3c5262', glow: '#dfe8f0' };
  const SUNRISE = { sky0: '#0d2433', sky1: '#2c4462', sky2: '#b9604c', sky3: '#f2ad5c', seaFar: '#c27a5e', seaNear: '#081a26', crest: '#ffd29a', cloud: '#5a4a5e', cloudLit: '#c98a7a', glow: '#ffd08a' };
  const GOLD = { sky0: '#0d2433', sky1: '#0f2a3c', sky2: '#3d4660', sky3: '#d28a5a', seaFar: '#8c6a5e', seaNear: '#081a26', crest: '#f2c08a', cloud: '#3a3c52', cloudLit: '#e0a07a', glow: '#ffd08a' };

  const SCENES = {
    title: Object.assign({}, NIGHT, { horizon: 0.72, moonA: 1, moonX: 0.81, moonY: 0.23, moonR: 52, stars: 1, clouds: 0.45, glowA: 0.85, glowX: 0.81, amp: 16, boatX: 0.735, boatZ: 0.4, boatLen: 220, lantern: 1, boatDark: 0.35, gullA: 0.85, gullY: 0.07 }),
    members: Object.assign({}, VIOLET, { horizon: 0.86, stars: 0.5, clouds: 0.3, amp: 9, boatX: 0.86, boatZ: 0.45, boatLen: 90, lantern: 0.6, boatDark: 0.3, gullA: 0.7, gullY: 0.12 }),
    author: Object.assign({}, NIGHT, { horizon: 0.9, stars: 0.6, clouds: 0.25, amp: 8, boatX: 0.6, boatZ: 0.5, boatLen: 70, lantern: 0.8, boatDark: 0.35 }),
    work: Object.assign({}, DUSK, { horizon: 0.66, sunA: 1, sunX: 0.78, sunY: 0.63, sunR: 40, glowA: 0.85, glowX: 0.78, clouds: 0.5, amp: 15, boatX: 0.66, boatZ: 0.42, boatLen: 200, boatDark: 0.05, veil: 0.82, labelA: 1,
      labels: [{ text: 'Thuyền = anh', boat: true }, { text: 'Biển = em', x: 0.86, y: 0.9, color: '#f2b65a' }] }),
    poem: Object.assign({}, NIGHT, { horizon: 0.9, moonA: 0.8, moonX: 0.93, moonY: 0.16, moonR: 26, stars: 0.7, clouds: 0.3, glowA: 0.6, glowX: 0.93, amp: 7, boatX: 0.2, boatZ: 0.2, boatLen: 40, lantern: 0.8, boatDark: 0.4, shade: 0.35 }),
    flow: Object.assign({}, NIGHT, { horizon: 0.93, stars: 0.5, clouds: 0.2, amp: 6, boatA: 0, boatX: 1.15, boatZ: 0.3, boatLen: 60 }),
    position: Object.assign({}, TEAL, { horizon: 0.87, stars: 0.3, clouds: 0.3, amp: 8, boatX: 0.86, boatZ: 0.5, boatLen: 80, lantern: 0.5, boatDark: 0.2, gullA: 0.6, gullY: 0.15 }),
    'line-1': [
      Object.assign({}, NIGHT, { horizon: 0.36, moonA: 0.7, moonX: 0.55, moonY: 0.2, moonR: 18, stars: 1, clouds: 0.2, glowA: 0.5, glowX: 0.55, amp: 7, boatX: 0.26, boatZ: 0.2, boatLen: 110, lantern: 1, boatDark: 0.35, heartA: 1, heartX: 0.1, heartY: 0.27, labelA: 1, morph: 1.6,
        labels: [{ text: 'anh', boat: true, italic: true, color: '#f2b65a' }, { text: 'em', x: 0.1, y: 0.385, italic: true }] }),
      { boatX: 0.84, boatZ: 0.04, boatLen: 34, morph: 9 }
    ],
    'line-2': Object.assign({}, STORM, { horizon: 0.66, clouds: 1, cloudSpeed: 30, amp: 48, wave: 380, speed: 1.7, sharp: 2.6, foam: 0.9, crestA: 0.45, boatX: 0.92, boatZ: 0.6, boatLen: 150, lantern: 1, boatDark: 0.45, rain: 1, storm: 1 }),
    levels: Object.assign({}, STORM, { horizon: 0.93, clouds: 0.7, cloudSpeed: 18, rain: 0.25, storm: 0.3, amp: 10, foam: 0.2, boatA: 0, boatX: 1.1, boatZ: 0.4, boatLen: 60, lantern: 1, boatDark: 0.45 }),
    'beauty-art': Object.assign({}, GOLD, { horizon: 0.885, sunA: 1, sunX: 0.6, sunY: 0.9, sunR: 26, glowA: 0.6, glowX: 0.6, clouds: 0.35, amp: 6, tower: 1, boatX: 0.3, boatZ: 0.45, boatLen: 60, boatDark: 0.2 }),
    connect: Object.assign({}, TEAL, { horizon: 0.92, stars: 0.3, clouds: 0.3, amp: 6, gullA: 1, gullY: 0.16, boatX: 0.5, boatZ: 0.4, boatLen: 50, lantern: 0.4, boatDark: 0.2 }),
    summary: Object.assign({}, NIGHT, { horizon: 0.93, stars: 0.8, clouds: 0.2, amp: 6, boatX: 0.5, boatZ: 0.3, boatLen: 46, lantern: 1, boatDark: 0.4 }),
    quiz: Object.assign({}, VIOLET, { horizon: 0.92, stars: 0.8, moonA: 0.9, moonX: 0.6, moonY: 0.11, moonR: 18, glowA: 0.5, glowX: 0.6, clouds: 0.25, amp: 6, boatX: 0.1, boatZ: 0.4, boatLen: 60, lantern: 1, boatDark: 0.35 }),
    thanks: [
      Object.assign({}, SUNRISE, { horizon: 0.74, sunA: 1, sunX: 0.68, sunY: 0.86, sunR: 62, glowA: 0.9, glowX: 0.68, stars: 0.15, clouds: 0.6, amp: 12, boatX: 0.58, boatZ: 0.38, boatLen: 160, boatDark: 0.1, gullA: 1, gullY: 0.05, gull: '#20202c' }),
      { sunY: 0.7, morph: 5 }
    ]
  };

  // Khung tranh nhỏ trong slide (không morph, vẽ theo kích thước riêng)
  const MINIS = {
    maker: Object.assign({}, NIGHT, { horizon: 0.55, stars: 1, moonA: 1, moonX: 0.18, moonY: 0.22, moonR: 7, glowA: 0.8, glowX: 0.18, amp: 6, wave: 90, boatX: 0.58, boatZ: 0.55, boatLen: 56, lantern: 1, boatDark: 0.3 }),
    wind: { sky0: '#16303f', sky1: '#24475a', sky2: '#4f7486', sky3: '#86a5b0', horizon: 0.42, seaFar: '#5b8696', seaNear: '#0c2a38', crest: '#cfe3e8', crestA: 0.5, amp: 16, wave: 200, speed: 2, sharp: 2.2, foam: 0.35, clouds: 0.7, cloud: '#5c7482', cloudLit: '#c4d4da', cloudSpeed: 40, boatX: 0.7, boatZ: 0.55, boatLen: 50, boatDark: 0.1 },
    tempest: { sky0: '#07080c', sky1: '#140d14', sky2: '#2a1520', sky3: '#4a2228', horizon: 0.4, seaFar: '#4a2a30', seaNear: '#08050a', crest: '#e0674c', crestA: 0.55, amp: 30, wave: 240, speed: 2.4, sharp: 2.8, foam: 0.6, clouds: 1, cloud: '#1a1016', cloudLit: '#5a2f3a', cloudSpeed: 60, rain: 0.5, storm: 1, boatX: 0.72, boatZ: 0.55, boatLen: 50, boatDark: 0.5, lantern: 1 },
    song: Object.assign({}, NIGHT, { horizon: 0.35, moonA: 1, moonX: 0.75, moonY: 0.16, moonR: 9, glowA: 0.9, glowX: 0.75, stars: 0.8, amp: 10, wave: 120, boatA: 0 }),
    ben: Object.assign({}, DUSK, { horizon: 0.42, sunA: 1, sunX: 0.2, sunY: 0.38, sunR: 10, glowA: 0.7, glowX: 0.2, clouds: 0.3, pier: 1, boatX: 0.74, boatZ: 0.5, boatLen: 56, amp: 6, wave: 140 }),
    porthole: Object.assign({}, NIGHT, { horizon: 0.58, moonA: 1, moonX: 0.24, moonY: 0.5, moonR: 15, glowA: 0.9, glowX: 0.24, stars: 1, clouds: 0.3, amp: 10, wave: 160, boatX: 0.64, boatZ: 0.5, boatLen: 70, lantern: 1, boatDark: 0.35 })
  };

  /* ---------- Ghép với reveal.js ---------- */
  const now = () => performance.now() / 1000;
  let slideScale = 1;

  function stagesOf(id) {
    let cfg = SCENES[id] || SCENES.summary;
    if (!Array.isArray(cfg)) cfg = [cfg];
    const out = [];
    cfg.forEach((c, i) => out.push(i ? Object.assign({}, out[i - 1], c) : c));
    return out;
  }

  function Sea(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.R = new Renderer(1280, 720, 11);
    this.labels = null;
    this.cur = null;
    this.last = now();
    this.slideId = null;
  }
  Sea.prototype.resize = function () {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = window.innerWidth * dpr, h = window.innerHeight * dpr;
    const cap = Math.sqrt(Math.min(1, 2.6e6 / (w * h)));
    this.k = dpr * cap;
    this.canvas.width = Math.round(window.innerWidth * this.k);
    this.canvas.height = Math.round(window.innerHeight * this.k);
    const box = document.querySelector('.reveal .slides').getBoundingClientRect();
    this.box = box.width > 0 ? box : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    slideScale = this.box.width / 1280;
  };
  Sea.prototype.go = function (slide, first) {
    const id = slide.dataset.scene || slide.id;
    const raw = stagesOf(id);
    this.stages = raw.map((c) => ({ st: toState(c), morph: c.morph != null ? c.morph : BASE.morph, labels: c.labels }));
    this.stageIdx = 0;
    this.isStorm = this.stages[0].st.storm > 0.9;
    if (this.stages[0].labels) this.labels = this.stages[0].labels;
    if (!this.cur || first) {
      // Mở bài: trăng, sao hiện dần, thuyền từ ngoài khơi chạy vào
      this.cur = toState(Object.assign({}, raw[0], { boatX: 1.25, moonA: 0, sunA: 0, stars: 0, gullA: 0 }));
      this.stages[0].morph = 4.5;
    }
    this.from = this.cur;
    this.t0 = now();
    this.dur = this.stages[0].morph;
    // Nhịp tim trên hình khớp với tiếng tim đập (âm thanh phát sau 0,35 giây)
    this.R.heartT0 = this.t0 + 0.4;
  };
  Sea.prototype.frame = function (t, dt) {
    const S = this.stages[this.stageIdx];
    const p = this.dur > 0 ? clamp((t - this.t0) / this.dur, 0, 1) : 1;
    this.cur = blend(this.from, S.st, easeIO(p));
    if (p >= 1 && this.stageIdx < this.stages.length - 1) {
      this.stageIdx++;
      this.from = this.cur; this.t0 = t; this.dur = this.stages[this.stageIdx].morph;
    }
    const k = this.k, b = this.box, sc = b.width / 1280;
    const ctx = this.ctx;
    ctx.setTransform(k * sc, 0, 0, k * sc, k * b.left, k * b.top);
    const V = { x0: -b.left / sc, x1: (window.innerWidth - b.left) / sc, y0: -b.top / sc, y1: (window.innerHeight - b.top) / sc };
    this.R.render(ctx, this.cur, t, dt, V, { labels: this.labels, onStrike: this.isStorm ? strikeFx : null });
  };

  function strikeFx() {
    const el = document.getElementById('lightning');
    if (el) { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
    if (window.SeaSound) window.SeaSound.thunder();
  }

  function logical(canvas) {
    if (!canvas.dataset.w) {
      canvas.dataset.w = canvas.getAttribute('width');
      canvas.dataset.h = canvas.getAttribute('height');
    }
    return [+canvas.dataset.w, +canvas.dataset.h];
  }
  function fitCanvas(o) {
    const k = clamp(slideScale * (window.devicePixelRatio || 1), 1, 2.5);
    o.k = k;
    o.canvas.width = Math.round(o.W * k);
    o.canvas.height = Math.round(o.H * k);
  }

  function Mini(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    [this.W, this.H] = logical(canvas);
    const name = canvas.dataset.mini;
    this.P = toState(MINIS[name]);
    this.R = new Renderer(this.W, this.H, name.length * 97);
  }
  Mini.prototype.frame = function (t, dt) {
    const { ctx, k, W, H } = this;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    this.R.render(ctx, this.P, t, dt, { x0: 0, x1: W, y0: 0, y1: H }, {});
  };

  // Thuyền nhỏ chạy theo đường cảm xúc (slide "Mạch cảm xúc"), bám đúng ngọn bút đang vẽ.
  function Ride(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    [this.W, this.H] = logical(canvas);
    this.path = document.querySelector(canvas.dataset.path);
    this.len = this.path.getTotalLength();
  }
  Ride.prototype.frame = function (t, dt, te) {
    const { ctx, k, W, H, path, len } = this;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // Canvas rộng hơn biểu đồ (lề trái/trên) để cột buồm không bị cắt
    ctx.translate(+this.canvas.dataset.ox || 0, +this.canvas.dataset.oy || 0);
    const p = clamp((te - 0.2) / 2.4, 0, 1);
    const L = len * (1 - Math.pow(1 - p, 2)) * 0.9;
    const at = (d) => path.getPointAtLength(clamp(d, 0, len));
    const a0 = at(L - 4), a1 = at(L + 4), pt = at(L);
    for (let i = 1; i <= 12; i++) {
      const q = at(L - i * 16);
      ctx.fillStyle = `rgba(255,236,190,${(0.5 - i * 0.04) * Math.min(1, p * 4)})`;
      ctx.beginPath(); ctx.arc(q.x + Math.sin(t * 3 + i) * 2, q.y - 3 + Math.cos(t * 2.4 + i) * 2, 2.6 - i * 0.16, 0, TAU); ctx.fill();
    }
    ctx.save();
    ctx.translate(pt.x, pt.y - 3 + Math.sin(t * 2.2) * 2.5);
    ctx.rotate(Math.atan2(a1.y - a0.y, a1.x - a0.x) + Math.sin(t * 1.6) * 0.06);
    const s = 78 / 200;
    ctx.scale(s, s);
    drawBoat(ctx, { t, dark: 0.15, lantern: 1 });
    ctx.restore();
  };

  window.SeaScene = {
    drawBoat,
    attach(Reveal) {
      const canvas = document.getElementById('sea');
      const sea = new Sea(canvas);
      const parts = [
        ...[...document.querySelectorAll('canvas[data-mini]')].map((c) => new Mini(c)),
        ...[...document.querySelectorAll('canvas.flow-ride')].map((c) => new Ride(c))
      ];
      let active = [];
      const resize = () => { sea.resize(); parts.forEach(fitCanvas); };
      const enter = (slide, first) => {
        sea.go(slide, first);
        const tNow = now();
        const keep = active.filter((a) => !slide.contains(a.canvas)).map((a) => Object.assign(a, { leaveAt: tNow + 1.3 }));
        const fresh = parts.filter((a) => slide.contains(a.canvas));
        fresh.forEach((a) => { a.enterAt = tNow; a.leaveAt = Infinity; });
        active = fresh.concat(keep);
      };
      let last = now();
      const loop = () => {
        const t = now(), dt = Math.min(0.05, t - last);
        last = t;
        sea.frame(t, dt);
        active = active.filter((a) => a.leaveAt > t);
        active.forEach((a) => a.frame(t, dt, t - a.enterAt));
        requestAnimationFrame(loop);
      };
      Reveal.on('ready', (e) => {
        resize();
        // Vẽ sẵn một khung cho mọi tranh nhỏ (để chế độ xem tổng quan không bị trống)
        parts.forEach((a) => a.frame(0, 0.016, 10));
        enter(e.currentSlide, true);
        requestAnimationFrame(loop);
      });
      Reveal.on('slidechanged', (e) => enter(e.currentSlide));
      Reveal.on('resize', () => setTimeout(resize, 0));
      window.addEventListener('resize', () => setTimeout(resize, 60));
    }
  };
})();
