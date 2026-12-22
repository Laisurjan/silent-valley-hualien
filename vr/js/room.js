/* 縱谷無言・虛實展間 — 403 教室（敘原基地）
 * 尺寸依據：工程預算書數量計算式（淨寬 10.6 m 東西向 × 長 12.39 m 南北向 × 高 2.9 m）。
 * 牆面、地板、桌子配置依據：115 年 12 月 21 日現場照片（完工實景，施工中的空中管線不畫）。
 * 照片沒有量尺，家具位置是目測估計，不是測量值。
 */
(function () {
  'use strict';
  const SV = window.SV;
  const T = window.THREE;

  const W = 10.6, L = 12.39, H = 2.9, hx = W / 2, hz = L / 2;
  const ROW_S = 3.0; // 南側四張長桌連成一排的中心線（z）
  SV.DIM = {
    W, L, H, hx, hz, centerZ: -0.175,
    paintZ: [-2.7, -1.0, 0.7, 2.4], paintY: 1.93, paintS: 1.02,
    boardZ: -1.1, boardY: 1.62,
    exitZ: 5.15, exitY: 1.86,            // 東牆靠門的白牆：出口留言
    display: { x: 3.95, z: -5.5, ry: -0.3 },
    refsZ: -3.62, // 86 吋螢幕（移動架，東北角）
    teacher: { x: 2.1, z: ROW_S },        // 南排最東側那張桌子當「公文桌」
    doorX: 3.8,
    sign: { x: 1.5, z: 5.45, ry: 1.754 }, // 展覽說明立牌：放在入口走道上，正對剛進門的人
  };

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  SV.rng = rng;

  // ---------- 程序貼圖 ----------
  function floorTexture() { // 灰色木紋卡扣地板
    const S = 1024, c = SV.canvas(S, S), x = c.getContext('2d'), r = rng(7);
    const plankH = S / 12;
    for (let i = 0; i < 12; i++) {
      let px = -r() * S * 0.5;
      while (px < S) {
        const len = S * (0.42 + r() * 0.2);
        const v = 104 + r() * 26;
        x.fillStyle = `rgb(${v + 5},${v + 2},${v - 3})`;
        x.fillRect(px, i * plankH, len, plankH);
        for (let k = 0; k < 26; k++) {
          const gy = i * plankH + r() * plankH;
          x.strokeStyle = `rgba(60,58,54,${0.04 + r() * 0.08})`;
          x.lineWidth = 0.6 + r() * 1.3;
          x.beginPath();
          x.moveTo(px, gy);
          x.bezierCurveTo(px + len * 0.3, gy + (r() - 0.5) * 6, px + len * 0.7, gy + (r() - 0.5) * 6, px + len, gy + (r() - 0.5) * 3);
          x.stroke();
        }
        x.fillStyle = 'rgba(40,38,36,0.3)';
        x.fillRect(px + len - 1.2, i * plankH, 1.6, plankH);
        px += len;
      }
      x.fillStyle = 'rgba(40,38,36,0.26)';
      x.fillRect(0, i * plankH, S, 1.4);
    }
    const t = SV.tex(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(W / 2.4, L / 2.4);
    const b = new T.CanvasTexture(c); // 同一張圖當凹凸與粗糙度：板縫會吃光、每片木板的亮面略有不同
    b.wrapS = b.wrapT = T.RepeatWrapping;
    b.repeat.copy(t.repeat);
    b.anisotropy = SV.maxAniso || 4;
    t.userData.bump = b;
    return t;
  }

  // 牆面的受光：靠窗亮、遠窗暗，天花板與牆腳收暗，加一點粉刷的細紋
  function wallTexture(side) {
    const c = SV.canvas(1024, 280), x = c.getContext('2d'), r = rng(side ? 61 : 62), im = x.createImageData(1024, 280), d = im.data;
    for (let j = 0; j < 280; j++) for (let i = 0; i < 1024; i++) {
      const fu = i / 1023, fv = j / 279;
      let v = side ? 0.80 + 0.2 * Math.pow(fu, 1.4) : 0.93;
      v *= 1 - 0.13 * Math.pow(1 - fv, 5) - 0.1 * Math.pow(fv, 6);
      v += (r() - 0.5) * 0.012;
      const o = (j * 1024 + i) * 4;
      d[o] = 255 * v; d[o + 1] = 253 * v; d[o + 2] = 248 * v; d[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    const t = SV.tex(c);
    t.wrapS = T.RepeatWrapping;
    return t;
  }

  function tileTexture() { // 入口處保留的白色地磚
    const c = SV.canvas(256, 256), x = c.getContext('2d');
    x.fillStyle = '#e9e9e6'; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = '#b9b9b4'; x.lineWidth = 3;
    x.strokeRect(0, 0, 256, 256);
    const t = SV.tex(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }

  function woodTexture(base, seed, grain) {
    const c = SV.canvas(512, 512), x = c.getContext('2d'), r = rng(seed || 3);
    x.fillStyle = base;
    x.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 200; k++) {
      const gx = r() * 512;
      x.strokeStyle = `rgba(${grain || '120,90,55'},${0.03 + r() * 0.08})`;
      x.lineWidth = 0.6 + r() * 2;
      x.beginPath();
      x.moveTo(gx, 0);
      x.bezierCurveTo(gx + (r() - 0.5) * 14, 170, gx + (r() - 0.5) * 14, 340, gx + (r() - 0.5) * 8, 512);
      x.stroke();
    }
    const t = SV.tex(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }

  // 天花板：60 cm 輕鋼架、黑色跳色板、嵌入式循環扇
  const TILE = 0.6, COLS = 18, ROWS = 21;
  function ceilingLayout() {
    const black = [], fans = [], leds = [], downs = [];
    const r = rng(11);
    for (let cI = 2; cI <= 15; cI++) for (let rI = 2; rI <= 18; rI++) if ((cI + rI) % 2 === 0 && r() > 0.72) black.push([cI, rI]);
    black.length = Math.min(black.length, 30);
    [[3, 7], [3, 13], [9, 3], [9, 17], [14, 7], [14, 13]].forEach((p) => fans.push(p));
    [2, 6, 11, 15].forEach((cI) => { leds.push([cI, 2]); leds.push([cI, 18]); });
    leds.push([5, 10]); leds.push([12, 10]);
    black.filter((_, i) => i % 3 === 0).slice(0, 10).forEach((p) => downs.push(p));
    return { black, fans, leds, downs };
  }
  const tileX = (cI) => -COLS * TILE / 2 + (cI + 0.5) * TILE;
  const tileZ = (rI) => -ROWS * TILE / 2 + (rI + 0.5) * TILE;

  function ceilingTexture(lay) {
    const px = 56, c = SV.canvas(COLS * px, ROWS * px), x = c.getContext('2d'), r = rng(5);
    for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
      const v = 232 + r() * 8;
      x.fillStyle = `rgb(${v},${v},${v - 4})`;
      x.fillRect(i * px, j * px, px, px);
    }
    lay.black.forEach(([i, j]) => { x.fillStyle = '#232427'; x.fillRect(i * px, j * px, px, px); });
    lay.fans.forEach(([i, j]) => {
      x.fillStyle = '#e4e3de'; x.fillRect(i * px, j * px, px, px);
      x.strokeStyle = '#9a9891'; x.lineWidth = 1.5;
      for (let k = 1; k <= 5; k++) { x.beginPath(); x.arc((i + 0.5) * px, (j + 0.5) * px, k * px * 0.085, 0, Math.PI * 2); x.stroke(); }
      x.fillStyle = '#7c7a74'; x.beginPath(); x.arc((i + 0.5) * px, (j + 0.5) * px, px * 0.08, 0, Math.PI * 2); x.fill();
    });
    x.strokeStyle = 'rgba(150,148,140,0.85)'; x.lineWidth = 2;
    for (let i = 0; i <= COLS; i++) { x.beginPath(); x.moveTo(i * px, 0); x.lineTo(i * px, c.height); x.stroke(); }
    for (let j = 0; j <= ROWS; j++) { x.beginPath(); x.moveTo(0, j * px); x.lineTo(c.width, j * px); x.stroke(); }
    return SV.tex(c);
  }

  // 東牆的黑色洞洞板，斜掛三條織帶（依現場照片的顏色；帶子上的織紋只畫成小點，不臨摹圖樣）
  function pegPanelTexture(band, dot) {
    const Wp = 248, Hp = 700, c = SV.canvas(Wp, Hp), x = c.getContext('2d');
    x.fillStyle = '#1d1e21'; x.fillRect(0, 0, Wp, Hp);
    x.fillStyle = '#3b3d42';
    for (let i = 0; i < 12; i++) for (let j = 0; j < 34; j++) { x.beginPath(); x.arc(14 + i * 20, 14 + j * 20, 2.6, 0, Math.PI * 2); x.fill(); }
    for (let k = 0; k < 3; k++) {
      const y0 = 250 + k * 215;
      x.save();
      x.translate(0, y0); x.rotate(-Math.atan2(210, Wp));
      x.fillStyle = band; x.fillRect(-40, -17, 420, 34);
      x.fillStyle = dot;
      for (let d = -30; d < 400; d += 16) { x.beginPath(); x.moveTo(d, -9); x.lineTo(d + 7, 0); x.lineTo(d, 9); x.lineTo(d - 7, 0); x.closePath(); x.fill(); }
      x.restore();
    }
    return SV.tex(c);
  }

  function skyTexture() { // 窗外天光＋百葉
    const c = SV.canvas(128, 256), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#e3ecf2'); g.addColorStop(0.6, '#f4f5f0'); g.addColorStop(1, '#d8dccf');
    x.fillStyle = g; x.fillRect(0, 0, 128, 256);
    x.fillStyle = 'rgba(150,138,104,0.55)';
    for (let y = 6; y < 256; y += 13) x.fillRect(0, y, 128, 6);
    return SV.tex(c);
  }

  // 西牆：紅黃黑三色帶圍出山形與山景輸出，北端接菱形紋斜帶（依現場照片；菱形只畫大意）
  function westWallTexture() {
    const ppm = 190, c = SV.canvas(L * ppm, H * ppm), x = c.getContext('2d');
    const P = (u, v) => [u * ppm, (H - v) * ppm]; // u：從西南角往北的距離；v：離地高度
    const path = (pts) => { x.beginPath(); pts.forEach((p, i) => { const q = P(p[0], p[1]); if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); }); };
    // 山景：現場輸出用的同一張山形圖（251 × 234 cm 版面；山形本身寬約 2.41 m、頂點高約 1.95 m）
    const im = SV.imgs && SV.imgs.truku_mural_shape;
    const MU0 = 0.15, MU1 = 2.56, MAPEX = 1.62, MSH = 0.97, MTOP = 1.95;
    x.save();
    path([[MU0, 0], [MU0, MSH], [MAPEX, MTOP], [MU1, MSH], [MU1, 0]]); x.closePath(); x.clip();
    x.fillStyle = '#8f9a94'; x.fillRect(0, 0, 3.2 * ppm, H * ppm);
    if (im) {
      const kx = im.width / 1608, ky = im.height / 1500; // 原圖 1608 × 1500，山形範圍 (32,218)–(1578,1468)
      x.drawImage(im, 32 * kx, 218 * ky, 1546 * kx, 1250 * ky, MU0 * ppm, (H - MTOP) * ppm, (MU1 - MU0) * ppm, MTOP * ppm);
    }
    x.restore();
    // 菱形紋斜帶
    x.save();
    path([[9.2, 0.42], [12.39, 1.5], [12.39, 2.3], [9.2, 1.22]]); x.closePath(); x.clip();
    x.fillStyle = '#c8202c'; x.fillRect(9 * ppm, 0, 3.5 * ppm, H * ppm);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) {
      const u = 9.38 + i * 0.37 + j * 0.185, v = 0.72 + i * 0.125 + j * 0.34 + (j ? 0.06 : 0), q = P(u, v), s = 0.17 * ppm;
      x.fillStyle = '#17171a'; x.beginPath(); x.moveTo(q[0], q[1] - s); x.lineTo(q[0] + s * 0.72, q[1]); x.lineTo(q[0], q[1] + s); x.lineTo(q[0] - s * 0.72, q[1]); x.closePath(); x.fill();
      x.fillStyle = '#1f8a55'; x.beginPath(); x.moveTo(q[0], q[1] - s * 0.42); x.lineTo(q[0] + s * 0.3, q[1]); x.lineTo(q[0], q[1] + s * 0.42); x.lineTo(q[0] - s * 0.3, q[1]); x.closePath(); x.fill();
    }
    x.restore();
    // 三色帶
    const line = [[0, 1.07], [1.62, 2.17], [2.64, 1.12], [9.45, 1.12]];
    x.lineJoin = 'miter'; x.lineCap = 'butt'; x.lineWidth = 0.088 * ppm;
    [['#c8202c', 0.088], ['#e8b820', 0], ['#17171a', -0.088]].forEach(([col, dv]) => {
      x.strokeStyle = col;
      path(line.map((p) => [p[0], p[1] + dv]));
      x.stroke();
    });
    return SV.tex(c);
  }

  // ---------- 建構 ----------
  SV.buildRoom = function () {
    const g = new T.Group();
    g.name = 'room';
    const pick = [];
    const std = (o) => new T.MeshStandardMaterial(o);
    const box = (w, h, d, mat, x, y, z) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    const plane = (w, h, mat, x, y, z, ry, rx) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), mat);
      m.position.set(x, y, z);
      if (ry) m.rotation.y = ry;
      if (rx) m.rotation.x = rx;
      g.add(m);
      return m;
    };

    const wt = wallTexture(true), wtE = wt.clone();
    wtE.repeat.x = -1; // 東牆的左右和西牆相反，讓亮的一端都朝北窗
    wtE.needsUpdate = true;
    const wallMat = std({ color: 0xf3f2ee, roughness: 0.92, transparent: true, map: wallTexture(false) });
    const wallW = std({ color: 0xf3f2ee, roughness: 0.92, transparent: true, map: wt, emissive: 0x1c1b19 });
    const wallE = std({ color: 0xf3f2ee, roughness: 0.92, transparent: true, map: wtE, emissive: 0x2a2825 });
    const whiteMat = std({ color: 0xf5f5f2, roughness: 0.45 });
    const blackMat = std({ color: 0x1b1c1e, roughness: 0.5, metalness: 0.3 });
    const greyTop = std({ color: 0x5c5f63, roughness: 0.6 });
    const oakTex = woodTexture('#dcc7a3', 3);
    const oakMat = std({ map: oakTex, roughness: 0.62 });
    const frameMat = std({ color: 0xe9e9e6, roughness: 0.4, metalness: 0.5, transparent: true });

    // 地板
    const ft = floorTexture();
    const floor = plane(W, L, std({ map: ft, bumpMap: ft.userData.bump, bumpScale: 0.7, roughnessMap: ft.userData.bump, roughness: 1.25 }), 0, 0, 0, 0, -Math.PI / 2);
    floor.userData.floor = true;
    floor.receiveShadow = true;
    pick.push(floor);
    const tt = tileTexture();
    tt.repeat.set(9, 6);
    const tile = plane(2.7, 1.8, std({ map: tt, roughness: 0.35 }), hx - 1.35, 0.003, hz - 0.9, 0, -Math.PI / 2);
    tile.userData.floor = true;
    tile.receiveShadow = true;
    pick.push(tile);
    box(0.05, 0.012, 1.8, std({ color: 0x9a9c9f, roughness: 0.4, metalness: 0.6 }), hx - 2.7, 0.006, hz - 0.9);

    // 天花板
    const lay = ceilingLayout();
    const ceilMat = std({ map: ceilingTexture(lay), roughness: 0.95, transparent: true });
    plane(COLS * TILE, ROWS * TILE, ceilMat, 0, H, 0, 0, Math.PI / 2);
    const ledMat = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true });
    lay.leds.forEach(([i, j]) => plane(0.56, 0.56, ledMat, tileX(i), H - 0.004, tileZ(j), 0, Math.PI / 2));
    const downMat = new T.MeshBasicMaterial({ color: 0xfff0d2, toneMapped: false, transparent: true });
    const haloMat = new T.MeshBasicMaterial({ map: SV.radialTex('rgba(255,226,170,0.9)', 'rgba(255,226,170,0)'), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
    lay.downs.forEach(([i, j]) => {
      const d = new T.Mesh(new T.CircleGeometry(0.075, 20), downMat);
      d.rotation.x = Math.PI / 2;
      d.position.set(tileX(i), H - 0.004, tileZ(j));
      g.add(d);
      plane(0.7, 0.7, haloMat, tileX(i), H - 0.008, tileZ(j), 0, Math.PI / 2);
    });

    // 牆
    const wWest = plane(L, H, wallW, -hx, H / 2, 0, Math.PI / 2);
    const wEast = plane(L, H, wallE, hx, H / 2, 0, -Math.PI / 2);
    const wNorth = plane(W, H, wallMat, 0, H / 2, -hz, 0);
    const wSouth = plane(W, H, wallMat, 0, H / 2, hz, Math.PI);
    pick.push(wWest, wEast, wNorth, wSouth);
    wWest.receiveShadow = wEast.receiveShadow = wSouth.receiveShadow = true;

    // 牆腳與天花板邊緣的暗部（假環境遮蔽）
    const aoMat = new T.MeshBasicMaterial({ map: SV.vertTex([[0, 'rgba(0,0,0,0.3)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false });
    const ao = (len, x, z, rz, up) => {
      const m = new T.Mesh(new T.PlaneGeometry(len, up ? 0.5 : 0.7), aoMat);
      m.rotation.set(up ? Math.PI / 2 : -Math.PI / 2, 0, rz);
      m.position.set(x, up ? H - 0.006 : 0.005, z);
      g.add(m);
    };
    ao(W, 0, -hz + 0.35, Math.PI); ao(W, 0, hz - 0.35, 0); ao(L, -hx + 0.35, 0, -Math.PI / 2); ao(L, hx - 0.35, 0, Math.PI / 2);
    ao(W, 0, -hz + 0.25, 0, true); ao(W, 0, hz - 0.25, Math.PI, true); ao(L, -hx + 0.25, 0, -Math.PI / 2, true); ao(L, hx - 0.25, 0, Math.PI / 2, true);

    // 窗（下層百葉窗＋上層氣窗）
    const skyMat = new T.MeshBasicMaterial({ map: skyTexture(), toneMapped: false, transparent: true });
    function windowAt(xc, z, sign) {
      const zz = z + sign * 0.012, ry = sign > 0 ? 0 : Math.PI, f = 0.05;
      plane(1.43, 1.25, skyMat, xc, 1.6, zz, ry);
      plane(1.43, 0.36, skyMat, xc, 2.5, zz, ry);
      box(1.53, f, 0.08, frameMat, xc, 2.25, zz);
      box(1.53, f, 0.08, frameMat, xc, 2.7, zz);
      box(1.53, f, 0.1, frameMat, xc, 0.95, zz);
      box(f, 1.8, 0.08, frameMat, xc - 0.74, 1.82, zz);
      box(f, 1.8, 0.08, frameMat, xc + 0.74, 1.82, zz);
      box(0.04, 1.75, 0.06, frameMat, xc, 1.82, zz);
    }
    const winN = [-4.4, -2.64, -0.88, 0.88, 2.64, 4.4];
    winN.forEach((xc) => windowAt(xc, -hz, 1));
    for (let i = 0; i < 5; i++) box(0.3, H, 0.2, wallMat, (winN[i] + winN[i + 1]) / 2, H / 2, -hz + 0.1);
    [-4.1, -2.4, -0.7].forEach((xc) => windowAt(xc, hz, -1));

    // 北牆窗下木作矮櫃、南牆窗下白色矮櫃（灰色檯面）
    box(4.6, 0.8, 0.45, oakMat, -hx + 2.3, 0.4, -hz + 0.225);
    box(4.9, 0.82, 0.5, whiteMat, -hx + 2.45, 0.41, hz - 0.25);
    box(4.94, 0.04, 0.54, greyTop, -hx + 2.45, 0.84, hz - 0.27);
    for (let k = 1; k < 8; k++) box(0.008, 0.74, 0.008, greyTop, -hx + k * 0.6125, 0.41, hz - 0.502);

    // 入口：藍色門（東南角），門上有金框小窗
    const doorMat = std({ color: 0x3b587c, roughness: 0.55 });
    const goldMat = std({ color: 0xb8923f, roughness: 0.35, metalness: 0.7 });
    const DX = SV.DIM.doorX;
    box(1.9, 2.3, 0.06, std({ color: 0x6b6f76, roughness: 0.5, metalness: 0.4 }), DX, 1.15, hz - 0.02);
    [-0.445, 0.445].forEach((dx) => {
      box(0.87, 2.22, 0.05, doorMat, DX + dx, 1.12, hz - 0.055);
      box(0.2, 0.62, 0.012, goldMat, DX + dx, 1.62, hz - 0.083);
      box(0.14, 0.54, 0.014, skyMat, DX + dx, 1.62, hz - 0.085);
      box(0.03, 0.14, 0.05, frameMat, DX + dx * 0.72, 1.02, hz - 0.1);
    });

    // ---------- 東牆 ----------
    box(0.05, 0.95, L, oakMat, hx - 0.025, 0.475, 0);          // 淺木牆裙
    box(0.07, 0.025, L, oakMat, hx - 0.035, 0.96, 0);
    // 竹編交叉（牆面北半，延伸到白板上方）
    const bamboo = std({ color: 0xb8975d, roughness: 0.7 });
    const rb = rng(31);
    for (let i = 0; i < 11; i++) {
      const z0 = -5.9 + i * 0.62 + rb() * 0.2, lean = (i % 2 ? -1 : 1) * (0.55 + rb() * 0.7);
      const y0 = 0.98, y1 = 2.86, dz = lean, dy = y1 - y0, len = Math.hypot(dy, dz);
      const m = new T.Mesh(new T.CylinderGeometry(0.02, 0.022, len, 8), bamboo);
      m.position.set(hx - 0.026 - (i % 2) * 0.016, (y0 + y1) / 2, z0 + dz / 2); // 貼牆，在白板後面
      m.rotation.x = Math.atan2(dz, dy);
      g.add(m);
    }
    // 淡綠玻璃白板＋右側木作層架
    const bz = SV.DIM.boardZ;
    const board = box(0.025, 1.2, 3.0, std({ color: 0xe3efea, roughness: 0.12 }), hx - 0.06, SV.DIM.boardY, bz);
    box(0.16, 1.32, 0.34, oakMat, hx - 0.08, SV.DIM.boardY, bz + 1.72);
    [0.33, 0, -0.33].forEach((dy) => box(0.15, 0.3, 0.29, std({ color: 0xc8b28c, roughness: 0.8 }), hx - 0.071, SV.DIM.boardY + dy, bz + 1.72));
    // 三片洞洞板與配電箱
    const pegs = [[1.45, '#b24a6c', '#f0c9d4'], [2.98, '#b3283a', '#f2d48a'], [3.68, '#b9bcc0', '#5d6066']];
    pegs.forEach(([z, band, dot]) => {
      const m = plane(0.62, 1.75, std({ map: pegPanelTexture(band, dot), roughness: 0.75, metalness: 0.05 }), hx - 0.045, 1.86, z, -Math.PI / 2);
      box(0.03, 1.75, 0.62, blackMat, hx - 0.016, 1.86, z);
      pick.push(m);
    });
    box(0.1, 0.5, 0.72, std({ color: 0xb9bdb4, roughness: 0.5, metalness: 0.3 }), hx - 0.05, 1.6, 2.2);
    pick.push(board);

    // ---------- 西牆：三色帶、山景、菱形紋；前方白色玻璃門矮櫃 ----------
    plane(L, H, new T.MeshBasicMaterial({ map: westWallTexture(), transparent: true, toneMapped: false }), -hx + 0.006, H / 2, 0, Math.PI / 2);
    const cz = hz - 1.25;
    box(0.42, 0.9, 1.95, whiteMat, -hx + 0.21, 0.45, cz);
    box(0.46, 0.035, 1.99, greyTop, -hx + 0.23, 0.92, cz);
    const glass = std({ color: 0xdfe8ea, roughness: 0.1, metalness: 0.1 });
    for (let k = 0; k < 4; k++) box(0.01, 0.52, 0.36, glass, -hx + 0.425, 0.56, cz - 0.71 + k * 0.473);
    box(0.02, 0.09, L - 2.2, std({ color: 0x8b8d90, roughness: 0.6 }), -hx + 0.01, 0.045, -1.1);

    // 軌道燈（照西牆）
    box(0.035, 0.03, 7.4, blackMat, -hx + 1.05, H - 0.02, -0.15);
    SV.DIM.paintZ.forEach((z) => {
      const head = new T.Mesh(new T.CylinderGeometry(0.035, 0.045, 0.16, 12), blackMat);
      head.position.set(-hx + 0.98, H - 0.13, z);
      head.rotation.z = -0.75;
      g.add(head);
    });

    // ---------- 家具：三個 InstancedMesh（方塊、軟墊、圓柱，各自一次畫完） ----------
    const inst = [], pads = [], rods = [];
    const put = (list, x, y, z, sx, sy, sz, ry, color, rx) => list.push({ x, y, z, sx, sy, sz, ry: ry || 0, rx: rx || 0, color });
    const add = (x, y, z, sx, sy, sz, ry, color) => put(inst, x, y, z, sx, sy, sz, ry, color);
    const C_OAK = 0xdcc49c, C_BLK = 0x17181a, C_SEAT = 0x2b2d31, C_SCR = 0x0c0d10, C_RED = 0x7a2f2a, C_GRY = 0x55585c;
    const r = rng(41);
    const shadowMat = new T.MeshBasicMaterial({ map: SV.radialTex('rgba(0,0,0,0.26)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false });

    function chair(cx, cz2, face, color) {
      const ry = face + (r() - 0.5) * 0.5, s = Math.sin(ry), c = Math.cos(ry);
      put(pads, cx, 0.47, cz2, 0.48, 0.085, 0.46, ry, color || C_SEAT);
      put(pads, cx + s * 0.225, 0.78, cz2 + c * 0.225, 0.43, 0.46, 0.07, ry, color || C_SEAT, 0.13); // 椅背在遠離桌子的一側，略往後仰
      put(rods, cx + s * 0.215, 0.55, cz2 + c * 0.215, 0.05, 0.2, 0.022, ry, C_BLK, 0.13);
      put(rods, cx, 0.25, cz2, 0.05, 0.4, 0.05, ry, C_GRY);
      put(rods, cx, 0.11, cz2, 0.09, 0.07, 0.09, ry, C_BLK);
      [-1, 1].forEach((k) => { // 扶手
        const ax = cx + c * 0.25 * k, az = cz2 - s * 0.25 * k;
        put(pads, ax, 0.655, az, 0.05, 0.03, 0.25, ry, C_BLK);
        put(rods, ax, 0.56, az, 0.028, 0.18, 0.028, ry, C_BLK);
      });
      for (let k = 0; k < 5; k++) {
        const a = ry + (k * Math.PI * 2) / 5;
        add(cx + Math.sin(a) * 0.14, 0.075, cz2 + Math.cos(a) * 0.14, 0.035, 0.026, 0.28, a, C_BLK);
        put(pads, cx + Math.sin(a) * 0.275, 0.031, cz2 + Math.cos(a) * 0.275, 0.05, 0.06, 0.055, a, C_BLK); // 輪子
      }
    }
    // 四人桌 180 × 120：淺木桌面、兩端黑色口字腳、中央線槽；seats 列出要擺椅子的位置 [dx, 側(+1 南/-1 北)]
    function table(cx, cz2, seats) {
      add(cx, 0.735, cz2, 1.8, 0.04, 1.2, 0, C_OAK);
      add(cx, 0.757, cz2, 0.34, 0.004, 0.11, 0, C_GRY);
      [-0.82, 0.82].forEach((dx) => {
        add(cx + dx, 0.37, cz2 - 0.52, 0.06, 0.7, 0.06, 0, C_BLK);
        add(cx + dx, 0.37, cz2 + 0.52, 0.06, 0.7, 0.06, 0, C_BLK);
        add(cx + dx, 0.03, cz2, 0.06, 0.06, 1.1, 0, C_BLK);
        add(cx + dx, 0.695, cz2, 0.06, 0.05, 1.1, 0, C_BLK);
      });
      (seats || []).forEach(([dx, side]) => chair(cx + dx + (r() - 0.5) * 0.1, cz2 + side * (0.9 + r() * 0.1), side > 0 ? 0 : Math.PI));
      const sh = new T.Mesh(new T.PlaneGeometry(2.7, 2.6), shadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(cx, 0.007, cz2);
      g.add(sh);
    }
    const both = [[-0.45, 1], [0.45, 1], [-0.45, -1], [0.45, -1]];
    // 南側：四張連成一長排（最東那張是公文桌，南側留給玩家站）
    table(-3.3, ROW_S, both); table(-1.5, ROW_S, both); table(0.3, ROW_S, both);
    table(SV.DIM.teacher.x, ROW_S, [[-0.45, -1], [0.45, -1]]);
    // 西北：兩張併桌
    table(-2.7, -4.35, [[-0.45, -1], [0.45, -1]]); table(-2.7, -3.15, [[-0.45, 1], [0.45, 1]]);
    // 東北：兩張連排，放兩組電腦
    table(0.5, -4.3, [[-0.45, 1]]); table(2.3, -4.3, [[0.45, 1]]);
    chair(0.95, -3.35, 0, C_RED);
    [0.2, 2.0].forEach((px) => {
      add(px - 0.42, 0.975, -4.35, 0.2, 0.44, 0.44, 0, C_BLK);
      add(px + 0.15, 1.0, -4.42, 0.56, 0.33, 0.024, 0, C_SCR);
      add(px + 0.15, 0.8, -4.44, 0.06, 0.1, 0.05, 0, C_BLK);
      add(px + 0.15, 0.765, -4.1, 0.42, 0.016, 0.13, 0, C_BLK);
    });

    // 軟墊：把球面往方塊推，得到圓角飽滿的坐墊與椅背
    const padGeo = new T.SphereGeometry(0.5, 20, 14), pp = padGeo.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const f = (v) => Math.sign(v) * Math.pow(Math.min(1, Math.abs(v) * 2), 0.42) * 0.5;
      pp.setXYZ(i, f(pp.getX(i)), f(pp.getY(i)), f(pp.getZ(i)));
    }
    padGeo.computeVertexNormals();
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), col = new T.Color();
    const bake = (geo, mat, list) => {
      const furn = new T.InstancedMesh(geo, mat, list.length);
      list.forEach((it, i) => {
        e.set(it.rx, it.ry, 0);
        q.setFromEuler(e);
        m4.compose(new T.Vector3(it.x, it.y, it.z), q, new T.Vector3(it.sx, it.sy, it.sz));
        furn.setMatrixAt(i, m4);
        furn.setColorAt(i, col.setHex(it.color));
      });
      furn.instanceMatrix.needsUpdate = true;
      furn.instanceColor.needsUpdate = true;
      furn.computeBoundingSphere();
      furn.castShadow = true;
      furn.receiveShadow = true;
      g.add(furn);
      pick.push(furn);
    };
    bake(new T.BoxGeometry(1, 1, 1), std({ roughness: 0.48, metalness: 0.08 }), inst);
    bake(padGeo, std({ roughness: 0.82 }), pads);
    bake(new T.CylinderGeometry(0.5, 0.5, 1, 14), std({ roughness: 0.32, metalness: 0.6 }), rods);

    // ---------- 光 ----------
    const HEMI = 1.5, SUN = 4.6;
    const hemi = new T.HemisphereLight(0xfdfaf4, 0xa79a86, HEMI);
    const sun = new T.DirectionalLight(0xffdfae, SUN); // 北窗斜進來的日光：牆會擋光，只有窗格的形狀落在桌面與地板上
    const sunDir = new T.Vector3(0.34, -0.62, 1).normalize();
    sun.position.copy(sunDir).multiplyScalar(-14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -8; sun.shadow.camera.right = 8; sun.shadow.camera.top = 9; sun.shadow.camera.bottom = -9;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 28;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; sun.shadow.radius = 4;
    // 歷史層的光：一盞清冷的月光勾出桌椅輪廓，一盞暖光從地圖往上照
    const moon = new T.DirectionalLight(0x9db8e8, 0);
    moon.position.set(5, 7, -6);
    const ember = new T.PointLight(0xffc27a, 0, 6.5, 1.8);
    ember.position.set(-0.4, 0.75, SV.DIM.centerZ);
    g.add(hemi, sun, sun.target, moon, ember);
    // 擋日光的牆（只算影子，不畫出來）：北牆窗洞以外的部分與天花板
    const occ = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: T.DoubleSide });
    const block = (w, h, x, y) => { const m = box(w, h, 0.1, occ, x, y, -hz - 0.08); m.castShadow = true; };
    block(W + 2, 0.95, 0, 0.45); block(W + 2, 0.6, 0, H + 0.1);
    block(W + 2, 0.06, 0, 2.27);
    [-hx - 0.4].concat(winN).concat([hx + 0.4]).forEach((xc, i, a) => { if (i) { const l = i === 1 ? a[0] - 0.6 : a[i - 1] + 0.72, r2 = i === a.length - 1 ? xc + 0.6 : xc - 0.72; block(r2 - l, 2.2, (l + r2) / 2, 1.9); } });
    winN.forEach((xc) => block(0.05, 2, xc, 1.8));
    const roof = box(W + 2, 0.1, L + 2, occ, 0, H + 0.08, 0);
    roof.castShadow = true;
    const shafts = SV.lightShafts(g, winN, -hz, sunDir);
    const gloss = SV.mirror(g, new T.PlaneGeometry(W, L), { k: 0.3, blur: 3, rip: 0.004, y: 0.0068 });
    // 軌道燈打在畫上的光暈，白天也看得到
    const pool = new T.MeshBasicMaterial({ map: SV.radialTex('rgba(255,222,165,0.5)', 'rgba(255,222,165,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
    SV.DIM.paintZ.forEach((z) => plane(1.9, 2.3, pool, -hx + 0.008, 1.95, z, Math.PI / 2));


    // ---------- 歷史層的背景：教室暗下來時牆與天花板溶解，四周是太魯閣峽谷（低彩度版） ----------
    const back = new T.Group();
    back.visible = false;
    g.add(back);
    let backMat = null;
    const gim = SV.imgs && SV.imgs.truku_gorge_muted;
    if (gim) {
      const tx = SV.tex(gim);
      tx.wrapS = T.MirroredRepeatWrapping;
      tx.repeat.x = 2;
      const RB = 21, hgt = (Math.PI * RB) / (gim.width / gim.height);
      backMat = new T.MeshBasicMaterial({ map: tx, side: T.BackSide, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, fog: false, color: 0x66788f });
      const cyl = new T.Mesh(new T.CylinderGeometry(RB, RB, hgt, 72, 1, true), backMat);
      cyl.position.y = hgt / 2 - hgt * 0.34;
      cyl.rotation.y = Math.PI * 0.78;
      cyl.renderOrder = -5;
      back.add(cyl);
      const ground = new T.Mesh(new T.CircleGeometry(RB, 48), new T.MeshBasicMaterial({ color: 0x1c3a44, toneMapped: false }));
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -hgt * 0.34 + 0.05;
      ground.renderOrder = -6;
      back.add(ground);
    }
    // 歷史層的天空：峽谷上緣淡出，接到一片有星的夜空，星空緩緩轉動
    const sc = SV.canvas(2048, 1024), sx = sc.getContext('2d'), sr = rng(211);
    const sg = sx.createLinearGradient(0, 0, 0, 1024);
    sg.addColorStop(0, '#04060f'); sg.addColorStop(0.3, '#0a1226'); sg.addColorStop(0.5, '#1c3048'); sg.addColorStop(0.56, '#2c4a5c'); sg.addColorStop(1, '#0a1218');
    sx.fillStyle = sg; sx.fillRect(0, 0, 2048, 1024);
    for (let k = 0; k < 90; k++) { // 一道淡淡的銀河
      const u = sr(), bx0 = u * 2048, by = 270 + Math.sin(u * Math.PI * 2) * 150 + (sr() - 0.5) * 110, rad = 50 + sr() * 110;
      [-2048, 0, 2048].forEach((off) => { // 左右邊緣接得起來，球面上才沒有接縫
        const bx = bx0 + off;
        if (bx + rad < 0 || bx - rad > 2048) return;
        const mg = sx.createRadialGradient(bx, by, 0, bx, by, rad);
        mg.addColorStop(0, 'rgba(150,170,210,0.05)'); mg.addColorStop(1, 'rgba(150,170,210,0)');
        sx.fillStyle = mg; sx.fillRect(bx - rad, by - rad, rad * 2, rad * 2);
      });
    }
    for (let k = 0; k < 1500; k++) {
      const py = Math.pow(sr(), 1.5) * 520, px = sr() * 2048, big = sr() > 0.965;
      sx.fillStyle = `rgba(${sr() > 0.7 ? '255,236,200' : '215,230,255'},${(0.3 + sr() * 0.7) * (1 - py / 600)})`;
      sx.beginPath(); sx.arc(px, py, big ? 1.5 + sr() * 1.1 : 0.45 + sr() * 0.75, 0, Math.PI * 2); sx.fill();
    }
    const skyDomeMat = new T.MeshBasicMaterial({ map: SV.tex(sc), side: T.BackSide, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, fog: false });
    const skyDome = new T.Mesh(new T.SphereGeometry(60, 48, 24), skyDomeMat);
    skyDome.renderOrder = -8;
    back.add(skyDome);
    SV.onUpdate((dt) => { if (back.visible) skyDome.rotation.y += dt * 0.006; });
    if (backMat) { // 峽谷環景的上緣往天空淡出
      const ac = SV.canvas(4, 256), ax = ac.getContext('2d'), ag = ax.createLinearGradient(0, 0, 0, 256);
      ag.addColorStop(0, '#000'); ag.addColorStop(0.3, '#fff'); ag.addColorStop(1, '#fff');
      ax.fillStyle = ag; ax.fillRect(0, 0, 4, 256);
      backMat.alphaMap = new T.CanvasTexture(ac);
    }
    const fadeMats = [wallMat, wallW, wallE, ceilMat, ledMat, downMat, frameMat, skyMat, aoMat];
    const cDay = new T.Color(0xffffff), cNight = new T.Color(0x93a4cc);
    const ledDay = new T.Color(1.5, 1.46, 1.38), ledNight = new T.Color(0x23262b);
    const skyDay = new T.Color(0xffffff), skyNight = new T.Color(0x2a3550);

    const room = {
      structCount: g.children.length, // 到這裡為止加進來的都是教室本體（一比一 AR 時要藏起來）
      group: g,
      pick,
      sun,
      dusk: 0,
      spawn: { x: 4.3, z: 4.93, yaw: 1.754 - 0.2, pitch: -0.05 }, // 進門先看到展覽說明，右邊看得到整間教室
      // 行走範圍：室內矩形扣掉桌子與櫃子
      blocks: [
        { x0: 1.2, x1: 1.8, z0: 4.75, z1: 6.2 }, // 展覽說明立牌
        { x0: -4.45, x1: 3.25, z0: ROW_S - 1.15, z1: ROW_S + 1.15 },
        { x0: -3.85, x1: -1.55, z0: -5.5, z1: -2.2 },
        { x0: -0.65, x1: 3.45, z0: -5.3, z1: -3.05 },
        { x0: -hx, x1: -0.3, z0: hz - 0.75, z1: hz },
        { x0: -hx, x1: -4.65, z0: 3.75, z1: hz },
        { x0: -hx, x1: -0.5, z0: -hz, z1: -hz + 0.7 },
      ],
      clamp(p, from) {
        p.x = Math.min(hx - 0.4, Math.max(-hx + 0.4, p.x));
        p.z = Math.min(hz - 0.4, Math.max(-hz + 0.45, p.z));
        const inside = (v) => this.blocks.some((b) => v.x > b.x0 && v.x < b.x1 && v.z > b.z0 && v.z < b.z1);
        if (inside(p) && !(from && inside(from))) return false;
        return true;
      },
      setDusk(f) {
        this.dusk = f;
        hemi.intensity = HEMI + (0.32 - HEMI) * f;
        hemi.color.copy(cDay).lerp(cNight, f);
        sun.intensity = SUN * (1 - f);
        moon.intensity = 1.5 * f;
        ember.intensity = 5 * f;
        shafts.material.uniforms.k.value = Math.pow(1 - f, 2);
        shafts.visible = f < 0.97;
        pool.opacity = 1 - 0.6 * f;
        const gu = gloss.material.uniforms; // 白天是木地板的淡淡亮面；歷史層變成一片靜水，倒映光柱與山
        gu.k.value = 0.3 + 0.5 * f; gu.blur.value = 3 - 2.2 * f; gu.rip.value = 0.004 + 0.026 * f;
        if (SV.current === 'room') { SV.look.ao = 1 - 0.55 * f; SV.look.vig = 0.12 + 0.2 * f; }
        // 牆、天花板、窗一起淡出，露出峽谷
        const o = 1 - SV.smooth(0.2, 0.9, f);
        fadeMats.forEach((m) => { m.opacity = o; m.depthWrite = o > 0.98; });
        back.visible = f > 0.02 && SV.mode !== 'ar';
        if (backMat) backMat.opacity = SV.smooth(0.05, 0.85, f);
        skyDomeMat.opacity = SV.smooth(0.05, 0.85, f);
        this.wallOpacity = o;
        ledMat.color.copy(ledDay).lerp(ledNight, f);
        skyMat.color.copy(skyDay).lerp(skyNight, f);
        haloMat.opacity = 0.75 * f * o;
        if (SV.scene) SV.scene.environmentIntensity = 0.38 - 0.3 * f;
      },
    };
    SV.room = room;
    return room;
  };
})();
