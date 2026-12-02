/*
 * Cảnh vẽ bằng canvas cho bài "Dương phụ hành" (Cao Bá Quát). Không dùng ảnh.
 * Phong cách: tranh thuỷ mặc trên lụa – trời chàm, núi mực, sương, trăng, biển đêm.
 *
 * - Nền chung <canvas id="sea"> nằm sau mọi slide. Mỗi slide khai báo data-scene hoặc dùng id.
 *   Khi chuyển slide, mọi thông số (màu trời, trăng, núi, sương, sóng, con tàu Tây, thuyền người Nam,
 *   gió, mưa bụi) được nội suy dần: cảnh "morph" sang cảnh mới.
 * - Tàu Tây (có đôi vợ chồng ngồi ở đuôi tàu) và thuyền người Nam (có người ngồi lẻ loi, đèn le lói)
 *   cùng nổi theo mặt sóng: độ cao và góc nghiêng lấy từ con sóng dưới mũi và đuôi.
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
    sky0: '#070b16', sky1: '#101a2e', sky2: '#1d2c45', sky3: '#3a4a63',
    horizon: 0.72,
    moonX: 0.8, moonY: 0.22, moonR: 46, moonA: 0,
    sunX: 0.7, sunY: 0.95, sunR: 60, sunA: 0,
    stars: 0, clouds: 0.3, cloud: '#1a2438', cloudLit: '#8a96aa', cloudSpeed: 5,
    mountA: 0, mountH: 1, mount: '#0b1322', mountFar: '#2a3a55',
    mist: 0.3, mistC: '#8d9bb0',
    seaFar: '#33435d', seaNear: '#050a13', crest: '#c9d3e0', crestA: 0.3,
    amp: 10, wave: 300, speed: 0.8, sharp: 1.8,
    glow: '#f4ecd2', glowA: 0, glowX: 0.8,
    shipA: 0, shipX: 0.85, shipZ: 0.25, shipLen: 220, shipLight: 1, couple: 1, shipDark: 0.1,
    boatA: 1, boatX: 0.6, boatZ: 0.5, boatLen: 160, boatDir: 1, lantern: 0.6, figure: 1, boatDark: 0.2,
    gullA: 0, gull: '#e8e2d0', gullY: 0.1,
    drizzle: 0, wind: 0, dunes: 0,
    shade: 0, veil: 0, labelA: 0,
    morph: 1.8
  };

  const COLOR_KEYS = Object.keys(BASE).filter((k) => typeof BASE[k] === 'string');
  const NUM_KEYS = Object.keys(BASE).filter((k) => typeof BASE[k] === 'number' && k !== 'morph');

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
  function float(P, H, x, z, len, t) {
    const R = row(P, H, z);
    const half = len * 0.42;
    const yb = R.y - lift(P, x - half, t, R.s, z);
    const yf = R.y - lift(P, x + half, t, R.s, z);
    const yc = R.y - lift(P, x, t, R.s, z);
    return { y: (yb + yf + 2 * yc) / 4, a: Math.atan2(yf - yb, half * 2), s: R.s };
  }

  /* ---------- Lụa: vân sợi mờ phủ lên toàn cảnh ---------- */
  let silkTex = null;
  function silk() {
    if (silkTex) return silkTex;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const r = rng(7);
    // Sợi lụa ngắn, đứt quãng và rất mờ (sợi dài, đậm sẽ thành lưới ô vuông)
    for (let i = 0; i < 700; i++) {
      const light = r() < 0.5;
      g.fillStyle = light ? `rgba(255,246,220,${0.006 + r() * 0.012})` : `rgba(0,0,0,${0.01 + r() * 0.016})`;
      const x = r() * 256, y = r() * 256, l = 20 + r() * 70;
      if (r() < 0.65) g.fillRect(x, y, l, 0.7); else g.fillRect(x, y, 0.7, l);
    }
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `rgba(255,240,210,${r() * 0.03})`;
      g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1);
    }
    silkTex = c;
    return c;
  }
  const patterns = new WeakMap();
  function drawSilk(ctx, V) {
    let p = patterns.get(ctx);
    if (!p) { p = ctx.createPattern(silk(), 'repeat'); patterns.set(ctx, p); }
    ctx.fillStyle = p;
    ctx.fillRect(V.x0, V.y0, V.x1 - V.x0, V.y1 - V.y0);
  }
  function drawVignette(ctx, V) {
    const cx = (V.x0 + V.x1) / 2, cy = (V.y0 + V.y1) / 2;
    const r = Math.hypot(V.x1 - V.x0, V.y1 - V.y0) / 2;
    const g = ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r);
    g.addColorStop(0, 'rgba(3,5,10,0)'); g.addColorStop(1, 'rgba(3,5,10,.55)');
    ctx.fillStyle = g;
    ctx.fillRect(V.x0, V.y0, V.x1 - V.x0, V.y1 - V.y0);
  }

  /* ---------- Trời, trăng, mặt trời, sao, mây mực ---------- */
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
    let g = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * 6);
    g.addColorStop(0, `rgba(244,236,210,${0.28 * A})`); g.addColorStop(0.35, `rgba(244,236,210,${0.08 * A})`);
    g.addColorStop(1, 'rgba(244,236,210,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r * 6, y - r * 6, r * 12, r * 12);
    // Quầng trăng mờ
    ctx.strokeStyle = `rgba(244,236,210,${0.07 * A})`; ctx.lineWidth = r * 0.5;
    ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, TAU); ctx.stroke();
    g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, `rgba(255,252,240,${A})`); g.addColorStop(1, `rgba(232,220,186,${A})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(170,156,120,${0.22 * A})`;
    [[0.3, -0.25, 0.2], [-0.32, 0.22, 0.14], [0.12, 0.42, 0.1], [-0.15, -0.38, 0.08]].forEach(([dx, dy, rr]) => {
      ctx.beginPath(); ctx.ellipse(x + dx * r, y + dy * r, rr * r, rr * r * 0.85, 0, 0, TAU); ctx.fill();
    });
  }

  function drawSun(ctx, P, W, H) {
    if (P.sunA < 0.01) return;
    const x = P.sunX * W, y = P.sunY * H, r = P.sunR, A = P.sunA;
    let g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 6);
    g.addColorStop(0, `rgba(255,196,120,${0.5 * A})`); g.addColorStop(0.4, `rgba(240,140,90,${0.16 * A})`);
    g.addColorStop(1, 'rgba(240,140,90,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r * 6, y - r * 6, r * 12, r * 12);
    g = ctx.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
    g.addColorStop(0, `rgba(255,246,220,${A})`); g.addColorStop(0.7, `rgba(244,160,96,${A})`);
    g.addColorStop(1, `rgba(214,84,58,${A})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }

  function drawStars(ctx, P, H, V, t, stars) {
    if (P.stars < 0.01) return;
    const hy = H * P.horizon;
    for (const s of stars) {
      const y = s.y * hy * 0.85;
      const a = P.stars * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(t * s.v + s.ph))) * (1 - y / hy * 0.7);
      ctx.fillStyle = `rgba(246,240,220,${a})`;
      const x = V.x0 + s.x * (V.x1 - V.x0);
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.fill();
    }
  }

  // Mây kiểu vệt mực loang: các cụm bông bị dẹt theo chiều ngang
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
        ctx.save();
        ctx.translate(px, py); ctx.scale(2.4, 0.5);
        const g = ctx.createRadialGradient(0, -pr * 0.3, pr * 0.1, 0, 0, pr);
        g.addColorStop(0, css(P.cloudLit, 0.22 * P.clouds * c.a));
        g.addColorStop(0.5, css(P.cloud, 0.32 * P.clouds * c.a));
        g.addColorStop(1, css(P.cloud, 0));
        ctx.fillStyle = g;
        ctx.fillRect(-pr, -pr, pr * 2, pr * 2);
        ctx.restore();
      }
    }
  }

  /* ---------- Núi mực xa (đảo, bờ xứ lạ) ---------- */
  const MLAYERS = [
    { h: 0.2, p: [1.3, 4.1, 2.2, 0.7], k: 1, col: 'mountFar', a: 0.7, s: 0.6 },
    { h: 0.12, p: [3.7, 0.4, 5.1, 2.9], k: 1.7, col: 'mount', a: 0.95, s: 1 }
  ];
  function ridge(L, x, H) {
    const k = L.k;
    let n = 0.55 * Math.sin(x * 0.0042 * k + L.p[0]) + 0.3 * Math.sin(x * 0.0113 * k + L.p[1]) + 0.15 * Math.sin(x * 0.031 * k + L.p[2]);
    n = Math.pow(clamp(n * 0.5 + 0.55, 0, 1), 2.2);
    const m = clamp(Math.sin(x * 0.0019 * k + L.p[3]) * 1.6 + 0.4, 0, 1);
    return n * m * L.h * H;
  }
  function drawMountains(ctx, P, W, H, V) {
    if (P.mountA < 0.01) return;
    const hy = H * P.horizon;
    MLAYERS.forEach((L) => {
      const col = P[L.col];
      const top = hy - L.h * H * P.mountH;
      ctx.beginPath(); ctx.moveTo(V.x0 - 10, hy + 2);
      for (let x = V.x0 - 10; x <= V.x1 + 10; x += 6) ctx.lineTo(x, hy - ridge(L, x, H) * P.mountH);
      ctx.lineTo(V.x1 + 10, hy + 2); ctx.closePath();
      const g = ctx.createLinearGradient(0, top, 0, hy);
      g.addColorStop(0, css(col, P.mountA * L.a));
      g.addColorStop(0.55, css(mixc(col, P.mistC, 0.3), P.mountA * L.a * 0.85));
      g.addColorStop(1, css(P.mistC, P.mountA * L.a * 0.2));
      ctx.fillStyle = g; ctx.fill();
      // Nét mực chạy dọc sống núi
      ctx.strokeStyle = css(mixc(col, [0, 0, 0], 0.45), 0.55 * P.mountA * L.a);
      ctx.lineWidth = 1.6 * L.s;
      ctx.beginPath();
      let pen = false;
      for (let x = V.x0; x <= V.x1; x += 6) {
        const h = ridge(L, x, H) * P.mountH;
        if (h > 5) { const y = hy - h; if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y); pen = true; } else pen = false;
      }
      ctx.stroke();
    });
  }

  // Sương: dải mờ trôi ngang. near = true thì vẽ cả lớp sương sát mặt nước phía trước.
  function drawMist(ctx, P, W, H, V, t, bands, near) {
    if (P.mist < 0.01) return;
    const hy = H * P.horizon;
    const span = V.x1 - V.x0 + 600;
    for (const b of bands) {
      if (b.near !== near) continue;
      const x = V.x0 - 300 + (((b.x * span + t * b.v) % span) + span) % span;
      const y = hy + b.y * H;
      ctx.save();
      ctx.translate(x, y); ctx.scale(1, b.flat);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, b.r);
      g.addColorStop(0, css(P.mistC, b.a * P.mist));
      g.addColorStop(1, css(P.mistC, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-b.r, -b.r, b.r * 2, b.r * 2);
      ctx.restore();
    }
  }

  /* ---------- Tàu Tây dương ---------- */
  // Hệ toạ độ riêng: dài 200, mũi tàu bên phải, mực nước y = 0. Đôi vợ chồng ngồi ở đuôi tàu (bên trái).
  const SHIP_TOP = [12, -262];
  function drawShip(ctx, o) {
    const t = o.t, L = o.light, dk = o.dark || 0;
    const shade = (c, k) => css(mixc(c, [6, 10, 18], k));
    const masts = [[-38, 236], [12, 262], [60, 218]];
    // Dây chằng
    ctx.strokeStyle = 'rgba(14,18,28,.55)'; ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(60, -218); ctx.lineTo(142, -58);
    ctx.moveTo(12, -262); ctx.lineTo(60, -205);
    ctx.moveTo(-38, -236); ctx.lineTo(12, -244);
    ctx.moveTo(-38, -236); ctx.lineTo(-104, -52);
    ctx.moveTo(12, -262); ctx.lineTo(-66, -46);
    ctx.moveTo(60, -218); ctx.lineTo(22, -38);
    masts.forEach(([x, h]) => { [-1, 1].forEach((k) => { ctx.moveTo(x, -h * 0.62); ctx.lineTo(x + k * 15, -36); }); });
    ctx.stroke();
    // Thân tàu
    ctx.beginPath();
    ctx.moveTo(-104, -52);
    ctx.lineTo(-62, -46);
    ctx.quadraticCurveTo(10, -32, 96, -40);
    ctx.lineTo(108, -46);
    ctx.quadraticCurveTo(100, -6, 78, 8);
    ctx.quadraticCurveTo(0, 16, -84, 8);
    ctx.quadraticCurveTo(-100, -10, -104, -52);
    ctx.closePath();
    let g = ctx.createLinearGradient(0, -50, 0, 14);
    g.addColorStop(0, shade([70, 54, 46], dk)); g.addColorStop(1, shade([18, 13, 12], dk));
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = shade([200, 160, 92], 0.25 + dk * 0.5); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-100, -30); ctx.quadraticCurveTo(0, -14, 102, -26); ctx.stroke();
    // Cửa sổ dọc mạn: ánh đèn ấm
    for (let x = -66; x <= 84; x += 15) {
      const s = (x + 62) / 158;
      const yTop = (1 - s) * (1 - s) * -46 + 2 * (1 - s) * s * -32 + s * s * -40;
      const fl = 0.75 + 0.25 * Math.sin(t * 2.3 + x * 0.7) * Math.sin(t * 1.1 + x);
      ctx.fillStyle = L > 0.02 ? `rgba(255,${190 + (x % 3) * 8},110,${L * fl})` : 'rgba(10,10,12,.8)';
      ctx.fillRect(x - 3, yTop + 9, 6, 5);
    }
    // Cửa kính lớn ở đuôi tàu
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      ctx.fillStyle = `rgba(255,214,140,${L * (0.85 + 0.15 * Math.sin(t * 1.7 + i + j * 2))})`;
      ctx.fillRect(-101 + i * 8, -44 + j * 8, 6, 6);
    }
    // Lan can đuôi tàu, cột mũi
    ctx.strokeStyle = shade([40, 30, 26], dk); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-104, -60); ctx.lineTo(-60, -56);
    for (let x = -102; x <= -62; x += 8) { ctx.moveTo(x, -60 + (x + 104) * 0.09); ctx.lineTo(x, -52 + (x + 104) * 0.14); }
    ctx.stroke();
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(100, -44); ctx.lineTo(144, -60); ctx.stroke();
    // Cột buồm, xà ngang, buồm cuộn (ánh trăng)
    masts.forEach(([x, h]) => {
      ctx.strokeStyle = shade([34, 26, 22], dk); ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x, -38); ctx.lineTo(x, -h); ctx.stroke();
      [[0.38, 72], [0.6, 58], [0.82, 42]].forEach(([f, w]) => {
        const y = -h * f;
        ctx.strokeStyle = shade([34, 26, 22], dk); ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y); ctx.stroke();
        ctx.strokeStyle = `rgba(226,218,196,${0.85 * (1 - dk * 0.6)})`; ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.moveTo(x - w / 2 + 3, y + 3);
        for (let k = 1; k <= 4; k++) ctx.quadraticCurveTo(x - w / 2 + (k - 0.5) * w / 4, y + 7, x - w / 2 + k * w / 4 - (k === 4 ? 3 : 0), y + 3);
        ctx.stroke();
      });
    });
    // Cờ đuôi nheo trên đỉnh cột giữa
    ctx.fillStyle = shade([214, 84, 58], dk * 0.5);
    ctx.beginPath(); ctx.moveTo(12, -262);
    for (let i = 0; i <= 6; i++) ctx.lineTo(12 + i * 7, -262 + Math.sin(t * 6 + i * 0.9) * 2.4 * (i / 6) + i * 0.9);
    ctx.lineTo(12, -255); ctx.closePath(); ctx.fill();
    // Đèn treo đuôi tàu
    if (L > 0.01) {
      const fl = 0.9 + 0.1 * Math.sin(t * 7);
      g = ctx.createRadialGradient(-106, -70, 1, -106, -70, 60);
      g.addColorStop(0, `rgba(255,214,140,${0.5 * L * fl})`); g.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = g; ctx.fillRect(-170, -134, 128, 128);
      ctx.fillStyle = `rgba(255,232,170,${L})`; ctx.fillRect(-109, -75, 6, 8);
    }
    // Đôi vợ chồng: chồng áo sẫm, mũ cao; vợ áo trắng như tuyết, tựa đầu vào vai chồng
    if (o.couple > 0.01) {
      ctx.save();
      ctx.globalAlpha *= o.couple;
      const by = -57; // mặt ghế ở đuôi tàu
      ctx.fillStyle = '#121620';
      ctx.beginPath();
      ctx.moveTo(-82, by); ctx.lineTo(-68, by); ctx.lineTo(-70, by - 17); ctx.quadraticCurveTo(-75, by - 21, -81, by - 17); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(-75.5, by - 23, 3.6, 0, TAU); ctx.fill();
      ctx.fillRect(-79.5, by - 27.5, 8, 1.6); ctx.fillRect(-78, by - 34, 5, 7);
      // Váy trắng
      const glowW = ctx.createRadialGradient(-88, by - 10, 1, -88, by - 10, 22);
      glowW.addColorStop(0, 'rgba(255,250,236,.35)'); glowW.addColorStop(1, 'rgba(255,250,236,0)');
      ctx.fillStyle = glowW; ctx.fillRect(-112, by - 34, 48, 48);
      ctx.fillStyle = '#f4efe2';
      ctx.beginPath();
      ctx.moveTo(-98, by + 1); ctx.quadraticCurveTo(-90, by - 4, -86, by - 12);
      ctx.lineTo(-83, by - 19); ctx.quadraticCurveTo(-87, by - 21, -90, by - 18);
      ctx.quadraticCurveTo(-93, by - 8, -98, by + 1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-99, by + 1); ctx.lineTo(-80, by + 1); ctx.lineTo(-84, by - 6); ctx.lineTo(-95, by - 4); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(-81.5, by - 22, 3.1, 0, TAU); ctx.fill();
      ctx.fillStyle = '#5a3e2c';
      ctx.beginPath(); ctx.arc(-82.6, by - 23.4, 2.4, Math.PI * 0.8, Math.PI * 2.1); ctx.fill();
      ctx.beginPath(); ctx.arc(-85, by - 22, 1.8, 0, TAU); ctx.fill();
      // Cốc sữa trên tay
      ctx.fillStyle = 'rgba(255,252,244,.95)'; ctx.fillRect(-92, by - 12, 2.6, 3.4);
      ctx.restore();
    }
  }

  /* ---------- Thuyền người Nam ---------- */
  // Hệ toạ độ riêng: dài 200, mũi thuyền bên phải. Buồm cánh dơi, mui tre, mắt thuyền, đèn le lói,
  // một người ngồi lẻ loi ở mũi thuyền.
  const BOAT_TOP = [40, -190];
  function drawJunk(ctx, o) {
    const dk = o.dark || 0, t = o.t;
    const shade = (c, k) => css(mixc(c, [8, 12, 20], k));
    ctx.fillStyle = `rgba(220,226,230,${0.12 * (1 - dk * 0.5)})`;
    ctx.beginPath(); ctx.ellipse(4, 4, 104, 6, 0, 0, TAU); ctx.fill();
    // Thân
    ctx.beginPath();
    ctx.moveTo(-100, -30);
    ctx.quadraticCurveTo(-20, -12, 100, -36);
    ctx.quadraticCurveTo(86, 0, 40, 12);
    ctx.quadraticCurveTo(-40, 18, -84, 6);
    ctx.quadraticCurveTo(-98, -8, -100, -30);
    ctx.closePath();
    let g = ctx.createLinearGradient(0, -34, 0, 16);
    g.addColorStop(0, shade([92, 60, 40], dk)); g.addColorStop(1, shade([24, 15, 11], dk));
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = shade([150, 110, 70], 0.2 + dk * 0.5); ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-100, -30); ctx.quadraticCurveTo(-20, -12, 100, -36); ctx.stroke();
    // Mắt thuyền
    ctx.fillStyle = shade([226, 218, 198], dk * 0.6);
    ctx.beginPath(); ctx.ellipse(82, -20, 6, 3.4, -0.15, 0, TAU); ctx.fill();
    ctx.fillStyle = '#0b0b0e'; ctx.beginPath(); ctx.arc(83, -20, 2, 0, TAU); ctx.fill();
    ctx.strokeStyle = shade([200, 70, 50], dk * 0.6); ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(75, -24.5); ctx.quadraticCurveTo(82, -27.5, 89, -24.5); ctx.stroke();
    // Mui tre
    ctx.beginPath();
    ctx.moveTo(-58, -21); ctx.quadraticCurveTo(-22, -66, 14, -24); ctx.closePath();
    ctx.fillStyle = shade([52, 38, 28], dk * 0.7); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(140,104,66,.35)'; ctx.lineWidth = 1;
    for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.moveTo(-58 + k * 2, -21); ctx.quadraticCurveTo(-22, -62 + k * 6, 14 - k * 2, -24); ctx.stroke(); }
    ctx.restore();
    // Cột và buồm cánh dơi
    ctx.strokeStyle = shade([60, 42, 30], dk * 0.6); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(40, -26); ctx.lineTo(40, -190); ctx.stroke();
    const b = 6 * Math.sin(t * 1.1) + (o.wind || 0) * 10;
    ctx.beginPath();
    ctx.moveTo(38, -186);
    ctx.quadraticCurveTo(-8, -204, -60, -170);
    ctx.quadraticCurveTo(-76 - b, -108, -52, -44);
    ctx.lineTo(36, -40);
    ctx.closePath();
    g = ctx.createLinearGradient(38, 0, -70, 0);
    g.addColorStop(0, shade([160, 98, 62], dk * 0.65)); g.addColorStop(1, shade([108, 60, 38], dk * 0.7));
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(36,20,12,.6)'; ctx.lineWidth = 1.8;
    for (let i = 1; i <= 6; i++) {
      const f = i / 7;
      const ex = lerp(-60, -52, f) - 16 * Math.sin(Math.PI * f) - b * Math.sin(Math.PI * f);
      ctx.beginPath(); ctx.moveTo(40, -186 + f * 146); ctx.lineTo(ex - 6, lerp(-170, -44, f)); ctx.stroke();
    }
    ctx.restore();
    // Đèn treo đuôi thuyền: le lói
    ctx.strokeStyle = shade([60, 42, 30], dk * 0.6); ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-92, -30); ctx.lineTo(-92, -62); ctx.lineTo(-84, -62); ctx.stroke();
    if (o.lantern > 0.01) {
      const fl = o.flicker;
      g = ctx.createRadialGradient(-84, -54, 1, -84, -54, 46);
      g.addColorStop(0, `rgba(255,196,110,${0.45 * o.lantern * fl})`); g.addColorStop(1, 'rgba(255,196,110,0)');
      ctx.fillStyle = g; ctx.fillRect(-132, -102, 96, 96);
      ctx.fillStyle = `rgba(214,96,60,${0.6 + 0.4 * o.lantern * fl})`;
      ctx.beginPath(); ctx.ellipse(-84, -54, 4, 5.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(255,224,150,${o.lantern * fl})`;
      ctx.beginPath(); ctx.ellipse(-84, -54, 2, 3, 0, 0, TAU); ctx.fill();
    }
    // Người ngồi lẻ loi ở mũi thuyền: áo dài sẫm, khăn đóng
    if (o.figure > 0.01) {
      ctx.save();
      ctx.globalAlpha *= o.figure;
      const by = -28;
      ctx.fillStyle = shade([30, 38, 58], dk * 0.5);
      ctx.beginPath();
      ctx.moveTo(52, by); ctx.lineTo(76, by);
      ctx.quadraticCurveTo(78, by - 9, 72, by - 11);
      ctx.lineTo(64, by - 10);
      ctx.quadraticCurveTo(66, by - 22, 63, by - 27);
      ctx.quadraticCurveTo(57, by - 29, 55, by - 24);
      ctx.quadraticCurveTo(52, by - 12, 52, by);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade([22, 18, 16], dk * 0.3);
      ctx.beginPath(); ctx.arc(60.5, by - 32, 4.2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#07080b';
      ctx.beginPath(); ctx.ellipse(60, by - 34.5, 5, 3, -0.1, 0, TAU); ctx.fill();
      // Tay đặt trên gối
      ctx.strokeStyle = shade([30, 38, 58], dk * 0.5); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(61, by - 22); ctx.lineTo(70, by - 12); ctx.stroke();
      ctx.restore();
    }
  }

  // Đặt vật lên mặt sóng: tự tính độ cao, góc nghiêng, có quán tính.
  function place(ctx, H, P, t, st, x, z, len, dir, alpha, draw, top) {
    const f = float(P, H, x, clamp(z, 0, 1), len, t);
    const k = st.dt ? 1 - Math.exp(-st.dt * 7) : 1;
    st.y = st.y == null ? f.y : lerp(st.y, f.y, k);
    st.a = st.a == null ? f.a : lerp(st.a, f.a, k);
    const sc = len / 200;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, st.y + 2 * sc);
    ctx.rotate(st.a);
    ctx.scale(sc * dir, sc);
    draw();
    ctx.restore();
    const ca = Math.cos(st.a), sa = Math.sin(st.a);
    const at = (px, py) => ({ x: x + ca * px * sc * dir - sa * py * sc, y: st.y + sa * px * sc * dir + ca * py * sc });
    return { x, y: st.y, a: st.a, sc, dir, at, top: at(top[0], top[1]) };
  }

  // Vệt đèn phản chiếu lăn tăn trên mặt nước
  function reflect(ctx, x, y, sc, a, t, w0, n) {
    for (let k = 0; k < n; k++) {
      const fl = 0.5 + 0.5 * Math.sin(t * 4 + k * 1.9 + x);
      ctx.fillStyle = `rgba(255,200,120,${0.3 * a * fl * (1 - k / n)})`;
      const w = (w0 + k * 5) * sc;
      ctx.fillRect(x - w / 2 + Math.sin(t * 2 + k) * 3 * sc, y + (12 + k * 9) * sc, w, 2.4 * sc + 0.6);
    }
  }

  /* ---------- Biển: vẽ từ xa tới gần, tàu và thuyền chen vào đúng lớp sóng ---------- */
  function drawSea(ctx, P, W, H, V, t, objs) {
    const crest = P.crest;
    const step = 7;
    const yEnd = Math.max(H + 40, V.y1 + 4);
    const lx = P.glowX * W;
    const queue = objs.filter((o) => o.a > 0.01).sort((a, b) => a.z - b.z);
    let qi = 0;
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
      g.addColorStop(0, css(mixc(col, crest, 0.12 + 0.1 * (1 - u))));
      g.addColorStop(1, css(col));
      ctx.fillStyle = g;
      ctx.fill();
      // Nét sóng kiểu bút lông: chỉ đọng ở phần đỉnh sóng
      if (u > 0.08 && i % 2 === 0) {
        ctx.strokeStyle = css(crest, P.crestA * (0.2 + 0.8 * u));
        ctx.lineWidth = 0.6 + 1.8 * R.s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const top = R.y - P.amp * R.s * 0.2;
        for (let j = 1; j < xs.length; j++) {
          if (ys[j] < top && ys[j - 1] < top) { ctx.moveTo(xs[j - 1], ys[j - 1]); ctx.lineTo(xs[j], ys[j]); }
        }
        ctx.stroke();
      }
      // Ánh trăng lấp lánh trên mặt nước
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
      while (qi < queue.length && nextU > queue[qi].z) queue[qi++].draw();
    }
    while (qi < queue.length) queue[qi++].draw();
  }

  /* ---------- Cồn cát (khung tranh "Bài ca ngắn đi trên bãi cát") ---------- */
  function drawDunes(ctx, P, W, H, t) {
    if (P.dunes < 0.01) return;
    const hy = H * P.horizon;
    const layers = [[0.0, '#a8875a', 0.08], [0.25, '#c4a26c', 0.12], [0.55, '#8a6a42', 0.16]];
    let walk = null;
    layers.forEach(([off, c, amp], li) => {
      const base = hy + (H - hy) * off;
      ctx.beginPath(); ctx.moveTo(-5, H + 5);
      for (let x = -5; x <= W + 5; x += 3) {
        const y = base - H * amp * (0.5 + 0.5 * Math.sin(x / W * 5.2 + li * 2.1)) * (0.6 + 0.4 * Math.sin(x / W * 11 + li));
        ctx.lineTo(x, y);
        if (li === 1 && walk == null && x > W * 0.6) walk = { x, y };
      }
      ctx.lineTo(W + 5, H + 5); ctx.closePath();
      const g = ctx.createLinearGradient(0, base - H * amp, 0, H);
      g.addColorStop(0, css(rgb(c), P.dunes)); g.addColorStop(1, css(mixc(rgb(c), [30, 20, 12], 0.6), P.dunes));
      ctx.fillStyle = g; ctx.fill();
      if (li === 1 && walk) {
        // Người đi trên cát, bước chậm, dấu chân phía sau
        ctx.fillStyle = `rgba(60,40,24,${0.6 * P.dunes})`;
        for (let k = 1; k < 7; k++) ctx.fillRect(walk.x - k * 7, walk.y + 1 + (k % 2) * 1.5, 2, 1.2);
        const bob = Math.abs(Math.sin(t * 2)) * 1.2;
        ctx.fillStyle = `rgba(24,20,24,${P.dunes})`;
        ctx.beginPath(); ctx.moveTo(walk.x - 3, walk.y); ctx.lineTo(walk.x + 3, walk.y); ctx.lineTo(walk.x + 1.5, walk.y - 11 - bob); ctx.lineTo(walk.x - 1.5, walk.y - 11 - bob); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(walk.x, walk.y - 14 - bob, 2.4, 0, TAU); ctx.fill();
      }
    });
  }

  /* ---------- Chim biển, mưa bụi, gió bể ---------- */
  function drawGulls(ctx, P, H, V, t, gulls) {
    if (P.gullA < 0.01) return;
    const span = V.x1 - V.x0 + 160;
    ctx.strokeStyle = css(P.gull, P.gullA);
    ctx.lineCap = 'round';
    for (const g of gulls) {
      const x = V.x0 - 80 + ((g.x * span + t * g.v) % span);
      const y = H * P.gullY + g.y * H * 0.2 + Math.sin(t * 0.6 + g.ph) * 9;
      const f = Math.sin(t * 0.35 + g.ph) > 0.55 ? 0.15 : Math.sin(t * 7.5 + g.ph * 3);
      const s = g.s;
      ctx.lineWidth = Math.max(1.2, s * 0.13);
      ctx.beginPath();
      ctx.moveTo(x - s, y - f * s * 0.45);
      ctx.quadraticCurveTo(x - s * 0.45, y - s * 0.32 - f * s * 0.12, x, y);
      ctx.quadraticCurveTo(x + s * 0.45, y - s * 0.32 - f * s * 0.12, x + s, y - f * s * 0.45);
      ctx.stroke();
    }
  }

  function drawDrizzle(ctx, P, V, dt, drops) {
    if (P.drizzle < 0.01) return;
    const n = Math.floor(drops.length * P.drizzle);
    const span = V.x1 - V.x0 + 300;
    ctx.strokeStyle = `rgba(210,220,230,${0.1 + 0.12 * P.drizzle})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const d = drops[i];
      d.y += d.v * dt * 60; d.x -= d.v * dt * 60 * 0.45;
      if (d.y > V.y1 + 20) { d.y = V.y0 - 30 - Math.random() * 60; d.x = Math.random() * 3000; }
      const x = V.x0 - 50 + (((d.x % span) + span) % span);
      ctx.moveTo(x, d.y); ctx.lineTo(x - d.l * 0.45, d.y + d.l);
    }
    ctx.stroke();
  }

  function drawWind(ctx, P, V, t, streaks) {
    if (P.wind < 0.01) return;
    const span = V.x1 - V.x0 + 800;
    ctx.lineCap = 'round';
    for (const s of streaks) {
      const x = V.x1 + 400 - ((s.x * span + t * s.v) % span);
      const y = V.y0 + s.y * (V.y1 - V.y0) + Math.sin(t * 0.8 + s.ph) * 10;
      const g = ctx.createLinearGradient(x, 0, x + s.l, 0);
      g.addColorStop(0, `rgba(220,228,236,0)`); g.addColorStop(0.5, `rgba(220,228,236,${0.16 * P.wind * s.a})`); g.addColorStop(1, 'rgba(220,228,236,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + s.l / 2, y - 6, x + s.l, y + 2); ctx.stroke();
    }
  }

  function bubble(ctx, text, x, y, a, color, italic) {
    ctx.font = italic ? 'italic 600 22px Lora, serif' : '600 19px "Be Vietnam Pro", sans-serif';
    const w = ctx.measureText(text).width + 30;
    ctx.fillStyle = `rgba(9,14,26,${0.84 * a})`;
    ctx.strokeStyle = `rgba(232,184,96,${0.55 * a})`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - 20, w, 38, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = css(rgb(color), a);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1);
  }

  /* ---------- Bộ vẽ một khung cảnh ---------- */
  function Renderer(W, H, seed) {
    const r = rng(seed);
    this.W = W; this.H = H; this.r = r;
    this.stars = Array.from({ length: 120 }, () => ({ x: r(), y: r(), r: 0.5 + r() * 1.1, v: 1 + r() * 2.5, ph: r() * TAU }));
    this.clouds = Array.from({ length: 6 }, () => {
      const c = { x: r(), y: 0.1 + r() * 0.55, w: 280 + r() * 300, h: 30 + r() * 22, v: 0.6 + r() * 0.8, a: 0.6 + r() * 0.4, puffs: [] };
      for (let i = 0; i < 14; i++) {
        const dx = (r() - 0.5) * 0.85;
        const mid = 1 - Math.abs(dx) * 2;
        c.puffs.push({ dx, dy: (r() - 0.5) * 0.4 - mid * 0.25, r: 0.45 + mid * 0.6 + r() * 0.35 });
      }
      return c;
    });
    this.mist = Array.from({ length: 16 }, (_, i) => {
      const near = i >= 9;
      return { x: r(), y: near ? 0.04 + r() * 0.22 : -0.02 + r() * 0.05, r: near ? 260 + r() * 220 : 220 + r() * 260, flat: near ? 0.16 : 0.12, v: (near ? 14 : 6) + r() * 10, a: near ? 0.16 + r() * 0.12 : 0.3 + r() * 0.25, near };
    });
    this.gulls = Array.from({ length: 4 }, () => ({ x: r(), y: r(), s: 10 + r() * 9, v: 22 + r() * 22, ph: r() * TAU }));
    this.drops = Array.from({ length: 260 }, () => ({ x: r() * 3000, y: r() * H, l: 10 + r() * 16, v: 9 + r() * 6 }));
    this.streaks = Array.from({ length: 26 }, () => ({ x: r(), y: r() * 0.9, l: 120 + r() * 240, v: 260 + r() * 240, a: 0.4 + r() * 0.6, ph: r() * TAU }));
    this.shipSt = {}; this.boatSt = {};
  }

  Renderer.prototype.render = function (ctx, P, t, dt, V, opt) {
    const { W, H } = this;
    opt = opt || {};
    drawSky(ctx, P, W, H, V);
    drawStars(ctx, P, H, V, t, this.stars);
    drawMoon(ctx, P, W, H);
    drawSun(ctx, P, W, H);
    drawClouds(ctx, P, H, V, t, this.clouds);
    drawGulls(ctx, P, H, V, t, this.gulls);
    drawMountains(ctx, P, W, H, V);
    drawMist(ctx, P, W, H, V, t, this.mist, false);
    let ship = null, boat = null;
    this.shipSt.dt = dt; this.boatSt.dt = dt;
    // Đèn thuyền người Nam "le lói": chập chờn không đều
    const flicker = 0.55 + 0.45 * Math.abs(Math.sin(t * 2.7) * Math.sin(t * 1.3 + 1) + 0.3 * Math.sin(t * 9.1));
    drawSea(ctx, P, W, H, V, t, [
      { z: P.shipZ, a: P.shipA, draw: () => {
        ship = place(ctx, H, P, t, this.shipSt, P.shipX * W, P.shipZ, P.shipLen, 1, P.shipA,
          () => drawShip(ctx, { t, light: P.shipLight, couple: P.couple, dark: P.shipDark }), SHIP_TOP);
        if (P.shipLight > 0.05) reflect(ctx, ship.x - 10 * ship.sc, ship.y, ship.sc, P.shipLight * P.shipA, t, 60, 7);
      } },
      { z: P.boatZ, a: P.boatA, draw: () => {
        boat = place(ctx, H, P, t, this.boatSt, P.boatX * W, P.boatZ, P.boatLen, P.boatDir, P.boatA,
          () => drawJunk(ctx, { t, lantern: P.lantern, figure: P.figure, dark: P.boatDark, wind: P.wind, flicker }), BOAT_TOP);
        if (P.lantern > 0.05) reflect(ctx, boat.x - 84 * boat.sc * P.boatDir, boat.y, boat.sc, P.lantern * flicker * P.boatA, t, 12, 5);
      } }
    ]);
    drawDunes(ctx, P, W, H, t);
    drawMist(ctx, P, W, H, V, t, this.mist, true);
    drawDrizzle(ctx, P, V, dt, this.drops);
    drawWind(ctx, P, V, t, this.streaks);
    if (P.labelA > 0.01 && opt.labels) {
      opt.labels.forEach((L) => {
        const o = L.ship ? ship : L.boat ? boat : null;
        if ((L.ship || L.boat) && !o) return;
        // Giữ nhãn trong khung hình (tàu có thể nằm sát mép phải)
        const x = clamp(o ? o.top.x : L.x * W, V.x0 + 130, Math.min(W, V.x1) - 130);
        const y = Math.max(V.y0 + 70, o ? o.top.y - 28 : L.y * H);
        bubble(ctx, L.text, x, y, P.labelA * (o ? (L.ship ? P.shipA : P.boatA) : 1), L.color || '#f1ead8', L.italic);
      });
    }
    if (P.shade > 0.01) { ctx.fillStyle = `rgba(6,10,20,${P.shade})`; ctx.fillRect(V.x0, V.y0, V.x1 - V.x0, V.y1 - V.y0); }
    if (P.veil > 0.01) {
      const g = ctx.createLinearGradient(0, 0, W * 0.62, 0);
      g.addColorStop(0, `rgba(6,10,20,${P.veil})`); g.addColorStop(0.75, `rgba(6,10,20,${P.veil * 0.6})`); g.addColorStop(1, 'rgba(6,10,20,0)');
      ctx.fillStyle = g; ctx.fillRect(V.x0, V.y0, W * 0.62 - V.x0, V.y1 - V.y0);
    }
    if (!opt.noSilk) { drawSilk(ctx, V); drawVignette(ctx, V); }
    return { ship, boat };
  };

  /* ---------- Bảng màu và cảnh của từng slide ---------- */
  const NIGHT = { sky0: '#070b16', sky1: '#101a2e', sky2: '#1d2c45', sky3: '#3a4a63', mount: '#0b1322', mountFar: '#2a3a55', mistC: '#8d9bb0', seaFar: '#33435d', seaNear: '#050a13', crest: '#c9d3e0', cloud: '#1a2438', cloudLit: '#8a96aa', glow: '#f4ecd2' };
  const DUSK = { sky0: '#141429', sky1: '#2e2a45', sky2: '#7a5560', sky3: '#d08f62', mount: '#191726', mountFar: '#5a4558', mistC: '#c79a86', seaFar: '#7a5a5e', seaNear: '#0a0c16', crest: '#f0c69a', cloud: '#3d3048', cloudLit: '#d89a7a', glow: '#ffd39a' };
  const COLD = { sky0: '#04070c', sky1: '#0b131c', sky2: '#17222d', sky3: '#2e3b46', mount: '#090f15', mountFar: '#25323d', mistC: '#7d8c96', seaFar: '#28363f', seaNear: '#03070b', crest: '#9fb0ba', cloud: '#111920', cloudLit: '#4b5a66', glow: '#d8e2ea' };
  const TEAL = { sky0: '#081520', sky1: '#0e2230', sky2: '#1a3a48', sky3: '#3b6470', mount: '#08141c', mountFar: '#284a56', mistC: '#86a6ac', seaFar: '#2f5a66', seaNear: '#04121a', crest: '#a9cdd0', cloud: '#173240', cloudLit: '#7fa2aa', glow: '#e8f2ee' };
  const DAWN = { sky0: '#1b2238', sky1: '#4a4a66', sky2: '#c27b62', sky3: '#f0b874', mount: '#2a2436', mountFar: '#8a6a70', mistC: '#e8c0a0', seaFar: '#b08068', seaNear: '#0e1420', crest: '#ffdcaa', cloud: '#6a5466', cloudLit: '#f0b08a', glow: '#ffd8a0' };

  const SCENES = {
    title: Object.assign({}, NIGHT, { horizon: 0.68, moonA: 1, moonX: 0.74, moonY: 0.2, moonR: 44, stars: 0.8, clouds: 0.55, mountA: 1, mist: 0.7, glowA: 0.8, glowX: 0.74, amp: 10,
      shipA: 1, shipX: 0.93, shipZ: 0.2, shipLen: 220, shipLight: 1, couple: 1, boatX: 0.72, boatZ: 0.62, boatLen: 170, lantern: 0.8, boatDark: 0.25, veil: 0.55 }),
    members: Object.assign({}, NIGHT, { horizon: 0.86, moonA: 0.8, moonX: 0.9, moonY: 0.14, moonR: 20, stars: 0.6, clouds: 0.3, mountA: 0.8, mountH: 0.6, mist: 0.5, glowA: 0.5, glowX: 0.9, amp: 7, boatX: 0.88, boatZ: 0.45, boatLen: 90, lantern: 0.7, boatDark: 0.3 }),
    author: Object.assign({}, DUSK, { horizon: 0.84, moonA: 0, stars: 0.2, clouds: 0.5, mountA: 1, mountH: 0.8, mist: 0.6, amp: 6, boatX: 0.42, boatZ: 0.4, boatLen: 70, lantern: 0.5, boatDark: 0.35, shade: 0.25 }),
    work: Object.assign({}, DUSK, { horizon: 0.64, moonA: 0.9, moonX: 0.7, moonY: 0.5, moonR: 30, stars: 0.3, clouds: 0.5, mountA: 1, mist: 0.6, glowA: 0.7, glowX: 0.7, amp: 11,
      shipA: 1, shipX: 0.9, shipZ: 0.28, shipLen: 230, shipLight: 0.9, couple: 1, boatX: 0.64, boatZ: 0.58, boatLen: 160, lantern: 0.8, boatDark: 0.2, veil: 0.85, labelA: 1,
      labels: [{ text: 'Tàu Tây dương', ship: true }, { text: 'Thuyền người Nam', boat: true, color: '#e8b860' }] }),
    poem: Object.assign({}, NIGHT, { horizon: 0.9, moonA: 0.8, moonX: 0.93, moonY: 0.13, moonR: 22, stars: 0.7, clouds: 0.3, mountA: 0.7, mountH: 0.5, mist: 0.5, glowA: 0.5, glowX: 0.93, amp: 6, boatX: 0.12, boatZ: 0.2, boatLen: 40, lantern: 0.8, boatDark: 0.4, shade: 0.5 }),
    flow: Object.assign({}, NIGHT, { horizon: 0.93, stars: 0.5, clouds: 0.25, mountA: 0.6, mountH: 0.4, mist: 0.4, amp: 5, boatA: 0, boatX: 1.15, boatZ: 0.3, boatLen: 60 }),
    position: Object.assign({}, TEAL, { horizon: 0.87, moonA: 0.6, moonX: 0.5, moonY: 0.12, moonR: 16, stars: 0.3, clouds: 0.3, mountA: 0.8, mountH: 0.6, mist: 0.5, glowA: 0.4, glowX: 0.5, amp: 7,
      shipA: 0.9, shipX: 0.9, shipZ: 0.3, shipLen: 90, shipLight: 0.8, boatX: 0.1, boatZ: 0.5, boatLen: 70, lantern: 0.7, boatDark: 0.25 }),
    'line-1': [
      Object.assign({}, NIGHT, { horizon: 0.6, moonA: 1, moonX: 0.66, moonY: 0.16, moonR: 30, stars: 0.9, clouds: 0.35, mountA: 0.9, mountH: 0.7, mist: 0.5, glowA: 0.7, glowX: 0.66, amp: 8,
        shipA: 1, shipX: 0.83, shipZ: 0.2, shipLen: 250, shipLight: 1, couple: 1, boatX: 0.6, boatZ: 0.04, boatLen: 50, lantern: 0.7, boatDark: 0.4, veil: 0.85, labelA: 1, morph: 1.6,
        labels: [{ text: 'thiếu phụ Tây dương', ship: true, italic: true }, { text: 'người Nam', boat: true, italic: true, color: '#e8b860' }] }),
      { shipX: 0.9, shipLen: 200, shipLight: 0.75, boatX: 0.68, boatZ: 0.5, boatLen: 150, morph: 8 }
    ],
    'line-2': Object.assign({}, COLD, { horizon: 0.62, moonA: 0.35, moonX: 0.62, moonY: 0.2, moonR: 26, stars: 0.2, clouds: 1, cloudSpeed: 14, mountA: 0.8, mountH: 0.7, mist: 1, glowA: 0.25, glowX: 0.62, amp: 14, speed: 1.1,
      shipA: 0.3, shipX: 0.98, shipZ: 0.02, shipLen: 60, shipLight: 0.5, couple: 0, boatX: 0.78, boatZ: 0.55, boatLen: 230, lantern: 0.55, boatDark: 0.35, drizzle: 0.5, wind: 1, veil: 0.8 }),
    levels: Object.assign({}, COLD, { horizon: 0.93, clouds: 0.6, cloudSpeed: 10, mountA: 0.6, mountH: 0.4, mist: 0.7, wind: 0.4, amp: 6, boatA: 0, boatX: 1.1, boatZ: 0.4, boatLen: 60 }),
    'beauty-art': Object.assign({}, DUSK, { horizon: 0.885, moonA: 0.9, moonX: 0.6, moonY: 0.72, moonR: 24, glowA: 0.6, glowX: 0.6, clouds: 0.35, mountA: 1, mountH: 0.7, mist: 0.6, amp: 6, boatX: 0.3, boatZ: 0.45, boatLen: 60, lantern: 0.6, boatDark: 0.3, shade: 0.15 }),
    connect: Object.assign({}, TEAL, { horizon: 0.92, moonA: 0.7, moonX: 0.85, moonY: 0.1, moonR: 16, stars: 0.4, clouds: 0.3, mountA: 0.8, mountH: 0.5, mist: 0.5, amp: 5, boatX: 0.5, boatZ: 0.4, boatLen: 50, lantern: 0.6, boatDark: 0.3 }),
    summary: Object.assign({}, NIGHT, { horizon: 0.93, stars: 0.8, clouds: 0.25, mountA: 0.7, mountH: 0.4, mist: 0.5, amp: 5, boatX: 0.5, boatZ: 0.3, boatLen: 46, lantern: 0.9, boatDark: 0.4 }),
    quiz: Object.assign({}, NIGHT, { horizon: 0.92, stars: 0.8, moonA: 0.9, moonX: 0.6, moonY: 0.1, moonR: 18, glowA: 0.5, glowX: 0.6, clouds: 0.25, mountA: 0.7, mountH: 0.45, mist: 0.5, amp: 5, boatX: 0.1, boatZ: 0.4, boatLen: 60, lantern: 0.9, boatDark: 0.35 }),
    thanks: [
      Object.assign({}, DAWN, { horizon: 0.74, sunA: 1, sunX: 0.7, sunY: 0.84, sunR: 50, glowA: 0.9, glowX: 0.7, stars: 0.1, clouds: 0.6, mountA: 1, mountH: 0.8, mist: 0.7, amp: 10,
        boatX: 0.62, boatZ: 0.42, boatLen: 170, boatDir: -1, lantern: 0, boatDark: 0.1, gullA: 1, gullY: 0.06, gull: '#2a2230' }),
      { sunY: 0.7, boatX: 0.56, morph: 6 }
    ]
  };

  // Khung tranh nhỏ trong slide (không morph, vẽ theo kích thước riêng)
  const MINIS = {
    maker: Object.assign({}, NIGHT, { horizon: 0.58, stars: 1, moonA: 1, moonX: 0.2, moonY: 0.24, moonR: 7, glowA: 0.8, glowX: 0.2, mountA: 1, mountH: 0.35, mist: 0.5, amp: 4, wave: 90, boatX: 0.6, boatZ: 0.55, boatLen: 56, lantern: 1, boatDark: 0.25 }),
    // Tranh minh hoạ ở slide tác giả (không phải chân dung thật)
    scholar: Object.assign({}, NIGHT, { horizon: 0.6, stars: 0.8, moonA: 1, moonX: 0.74, moonY: 0.2, moonR: 26, glowA: 0.8, glowX: 0.74, clouds: 0.5, mountA: 1, mountH: 0.55, mist: 0.8, amp: 6, wave: 160, boatX: 0.5, boatZ: 0.6, boatLen: 230, lantern: 0.9, boatDark: 0.15 }),
    sumvay: Object.assign({}, DUSK, { horizon: 0.78, moonA: 1, moonX: 0.2, moonY: 0.25, moonR: 16, glowA: 0.8, glowX: 0.2, clouds: 0.4, mountA: 1, mountH: 0.4, mist: 0.4, amp: 4, wave: 160, boatA: 0,
      shipA: 1, shipX: 0.6, shipZ: 0.5, shipLen: 300, shipLight: 1, couple: 1 }),
    bietli: Object.assign({}, COLD, { horizon: 0.72, moonA: 0.3, moonX: 0.8, moonY: 0.25, moonR: 14, clouds: 1, cloudSpeed: 12, mountA: 0.8, mountH: 0.4, mist: 1, amp: 6, wave: 160, drizzle: 0.5, wind: 1,
      boatX: 0.55, boatZ: 0.5, boatLen: 230, lantern: 0.5, boatDark: 0.3 }),
    tyba: Object.assign({}, NIGHT, { horizon: 0.5, moonA: 1, moonX: 0.75, moonY: 0.2, moonR: 9, glowA: 0.9, glowX: 0.75, stars: 0.8, mountA: 1, mountH: 0.5, mist: 0.7, amp: 4, wave: 120, boatX: 0.45, boatZ: 0.55, boatLen: 70, lantern: 1, figure: 1, boatDark: 0.2 }),
    baicat: Object.assign({}, DUSK, { horizon: 0.42, sunA: 1, sunX: 0.25, sunY: 0.36, sunR: 10, clouds: 0.3, mountA: 0.8, mountH: 0.35, mist: 0.5, dunes: 1, boatA: 0, amp: 2 }),
    // Chữ nằm ở nửa trên khung tròn, nên trăng, tàu, thuyền dồn xuống nửa dưới
    porthole: Object.assign({}, NIGHT, { horizon: 0.7, moonA: 1, moonX: 0.24, moonY: 0.6, moonR: 14, glowA: 0.9, glowX: 0.24, stars: 1, clouds: 0.2, mountA: 1, mountH: 0.3, mist: 0.6, amp: 5, wave: 160,
      shipA: 0.8, shipX: 0.86, shipZ: 0.15, shipLen: 46, shipLight: 0.9, couple: 0, boatX: 0.58, boatZ: 0.6, boatLen: 80, lantern: 0.9, boatDark: 0.25, shade: 0.15 })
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
  }
  Sea.prototype.resize = function () {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth * dpr, h = window.innerHeight * dpr;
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
    this.stages = raw.map((c) => ({ st: toState(c), morph: c.morph != null ? c.morph : BASE.morph }));
    this.stageIdx = 0;
    this.labels = raw[0].labels || null;
    if (!this.cur || first) {
      // Mở bài: trăng, núi hiện dần; tàu Tây và thuyền người Nam từ hai phía chạy vào
      this.cur = toState(Object.assign({}, raw[0], { boatX: -0.3, shipX: 1.4, moonA: 0, stars: 0, mountA: 0, mist: 0 }));
      this.stages[0].morph = 4.5;
    }
    this.from = this.cur;
    this.t0 = now();
    this.dur = this.stages[0].morph;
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
    this.R.render(ctx, this.cur, t, dt, V, { labels: this.labels });
  };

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

  // Thuyền nhỏ chạy theo đường mạch thơ, bám đúng ngọn bút đang vẽ.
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
    ctx.translate(+this.canvas.dataset.ox || 0, +this.canvas.dataset.oy || 0);
    const p = clamp((te - 0.2) / 2.6, 0, 1);
    const L = len * (1 - Math.pow(1 - p, 2)) * 0.9;
    const at = (d) => path.getPointAtLength(clamp(d, 0, len));
    const a0 = at(L - 4), a1 = at(L + 4), pt = at(L);
    for (let i = 1; i <= 12; i++) {
      const q = at(L - i * 16);
      ctx.fillStyle = `rgba(255,226,170,${(0.5 - i * 0.04) * Math.min(1, p * 4)})`;
      ctx.beginPath(); ctx.arc(q.x + Math.sin(t * 3 + i) * 2, q.y - 3 + Math.cos(t * 2.4 + i) * 2, 2.6 - i * 0.16, 0, TAU); ctx.fill();
    }
    ctx.save();
    ctx.translate(pt.x, pt.y - 3 + Math.sin(t * 2.2) * 2.5);
    ctx.rotate(Math.atan2(a1.y - a0.y, a1.x - a0.x) + Math.sin(t * 1.6) * 0.06);
    const s = 84 / 200;
    ctx.scale(s, s);
    drawJunk(ctx, { t, dark: 0.05, lantern: 1, figure: 1, flicker: 0.7 + 0.3 * Math.sin(t * 5) });
    ctx.restore();
  };

  window.SeaScene = {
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
