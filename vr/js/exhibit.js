/* 縱谷無言・虛實展間 — 展件
 * 教室裡的「虛」：地板上的縱谷地圖與時間軸、故事牆的四幅畫、玻璃白板上的審稿桌、
 * 互動螢幕上的學生談 AI、洞洞鋼板上的出口留言；走進畫裡是四個事件展間。
 * 文化守則：不放儀式與人物像；AI 生成文字與圖像一律標示；官方用語照錄時標色並註明；
 * 所有學生文字出自事件理解卡與審查會問卷，僅以「班級 座號・姓O名」呈現。
 */
(function () {
  'use strict';
  const SV = window.SV, T = window.THREE;
  let D, room, DIM, g, hx, hz, MAP;
  const PI = Math.PI;
  const glowSubs = [];
  SV.setGlow = (f) => glowSubs.forEach((fn) => fn(f));
  const basic = (o) => new T.MeshBasicMaterial(Object.assign({ toneMapped: false, fog: false }, o));
  const rocDate = (iso) => { const a = iso.split('-').map(Number); return `${a[0] - 1911} 年 ${a[1]} 月 ${a[2]} 日`; };
  const dual = (s) => s.split(/\s*[／/]\s*/);
  const AI_RED = '#B3261E';

  function pill(text, bg, fg, px) {
    const c = SV.canvas(720, 150), x = c.getContext('2d');
    SV.roundRect(x, 4, 4, 712, 142, 71);
    x.fillStyle = bg; x.fill();
    x.fillStyle = fg || '#F5F1EA';
    x.font = SV.font(px || 56, 900);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 360, 79, 660);
    return c;
  }

  // ====================================================================
  //  教室內展件
  // ====================================================================
  SV.buildExhibits = function () {
    D = SV.D; room = SV.room; DIM = SV.DIM; g = room.group; hx = DIM.hx; hz = DIM.hz;
    MAP = { x: -0.4, z: DIM.centerZ };
    buildFloorFx();
    buildSign();
    buildMap();
    buildTimeline();
    buildWall();
    buildBoard();
    buildDisplay();
    buildPegboard();
    buildRefs();
    defineStops();
    const motes = SV.motes(g, 240, { x: 0, y: 1.5, z: 0, sx: 5, sy: 1.4, sz: 5.9 }, 0xffd98a, 0.045);
    glowSubs.push((f) => { motes.material.opacity = 0.85 * f; });

    let f = 0, last = -1, duskOn = false;
    const head = new T.Vector3();
    SV.onUpdate((dt) => {
      let target;
      if (SV.mode === 'ar') target = 1;
      else if (SV.current !== 'room') { SV.scene.fog.density = 0; SV.look.ao = 0; SV.look.vig = 0.1; return; }
      else {
        SV.headPos(head);
        const dz = Math.abs(head.z - MAP.z);
        target = 1 - SV.smooth(2.3, 3.7, dz);
        if (head.x < -3.9) target = Math.max(target, 1 - SV.smooth(3.4, 4.6, dz));
        // 站到公文桌前也暗下來
        if (SV.gameOn && Math.hypot(head.x - DIM.teacher.x, head.z - (DIM.teacher.z + 1.5)) < 1.0) target = 1;
      }
      f += (target - f) * Math.min(1, dt * 1.7);
      SV.scene.fog.density = SV.mode === 'ar' ? 0 : 0.075 * f;
      if (Math.abs(f - last) > 0.002) { last = f; room.setDusk(f); SV.setGlow(f); }
      if (f > 0.5 !== duskOn) { duskOn = f > 0.5; if (SV.mode !== 'ar') SV.sfx(duskOn ? 'dusk' : 'dawn'); }
    });
    room.setDusk(0);
    SV.setGlow(0);
  };

  // ---------- 歷史層的地板：暗下來時木地板換成一片幽暗的未知大陸，貼地有薄霧流動 ----------
  function buildFloorFx() {
    const Wp = 640, Hp = Math.round((640 * DIM.L) / DIM.W), c = SV.canvas(Wp, Hp), x = c.getContext('2d');
    const img = x.createImageData(Wp, Hp), d = img.data, r = SV.rng(97);
    const cx = ((MAP.x + hx) / DIM.W) * Wp, cz = ((MAP.z + hz) / DIM.L) * Hp, ppm = Wp / DIM.W;
    // 幽暗的未知大陸：深色海面上浮出陸塊的輪廓，海岸線微微發亮，陸地裡有淡淡的等高線
    const hash = (ix, iy) => { let h = (ix * 374761393 + iy * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const vnoise = (px, py) => {
      const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a0 = hash(ix, iy), b0 = hash(ix + 1, iy), c1 = hash(ix, iy + 1), d1 = hash(ix + 1, iy + 1);
      return a0 + (b0 - a0) * ux + (c1 - a0) * uy + (a0 - b0 - c1 + d1) * ux * uy;
    };
    const fbm = (px, py) => vnoise(px, py) * 0.5 + vnoise(px * 2.1 + 9, py * 2.1 + 4) * 0.27 + vnoise(px * 4.3 + 3, py * 4.3 + 17) * 0.15 + vnoise(px * 8.7, py * 8.7) * 0.08;
    for (let j = 0; j < Hp; j++) for (let i = 0; i < Wp; i++) {
      const wx = i / ppm, wz = j / ppm, dist = Math.hypot((i - cx) / ppm, ((j - cz) / ppm) * 0.8);
      const land = fbm(wx * 0.62, wz * 0.62) + 0.2 * Math.max(0, 1 - dist / 5.5); // 往地圖中心陸地較多
      const o = (j * Wp + i) * 4, grain = (hash(i, j) - 0.5) * 5;
      let rr, gg, bb;
      if (land < 0.52) { // 海
        const depth = Math.max(0, 0.52 - land), wave = Math.max(0, 1 - Math.abs(((0.52 - land) * 16) % 1 - 0.5) * 9) * Math.max(0, 1 - depth * 7);
        rr = 4 + wave * 26; gg = 9 + wave * 44; bb = 15 + wave * 50 + depth * 14;
      } else { // 陸
        const hgt = land - 0.52, line = Math.max(0, 1 - Math.abs((hgt * 17) % 1 - 0.5) * 11);
        rr = 13 + hgt * 60 + line * 42; gg = 24 + hgt * 62 + line * 36; bb = 22 + hgt * 30 + line * 16;
      }
      const coast = Math.max(0, 1 - Math.abs(land - 0.52) * 150);
      d[o] = rr + coast * 120 + grain; d[o + 1] = gg + coast * 165 + grain; d[o + 2] = bb + coast * 150 + grain;
      d[o + 3] = 244;
    }
    x.putImageData(img, 0, 0);
    for (let k = 0; k < 70; k++) { // 零星微光
      const px = r() * Wp, py = r() * Hp;
      x.fillStyle = `rgba(190,225,215,${0.12 + r() * 0.3})`;
      x.beginPath(); x.arc(px, py, 0.5 + r() * 1.1, 0, PI * 2); x.fill();
    }
    const vg = x.createRadialGradient(cx, cz, Wp * 0.25, cx, cz, Hp * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    x.fillStyle = vg; x.fillRect(0, 0, Wp, Hp);
    // 貼地的薄霧，兩層以不同速度緩緩流動
    const mc = SV.canvas(256, 256), mx = mc.getContext('2d'), mi = mx.createImageData(256, 256);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const tx = i / 256, ty = j / 256, per = (u, v) => fbm(u * 5, v * 5); // 四角混合成可無縫重複
      const n = per(tx, ty) * (1 - tx) * (1 - ty) + per(tx - 1, ty) * tx * (1 - ty) + per(tx, ty - 1) * (1 - tx) * ty + per(tx - 1, ty - 1) * tx * ty;
      const o = (j * 256 + i) * 4;
      mi.data[o] = 150; mi.data[o + 1] = 180; mi.data[o + 2] = 185; mi.data[o + 3] = Math.max(0, n - 0.42) * 420;
    }
    mx.putImageData(mi, 0, 0);
    const mists = [0.16, 0.42].map((my, i) => {
      const t = SV.tex(mc);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(1.6 + i * 0.7, 1.9 + i * 0.7);
      const mm = new T.Mesh(new T.PlaneGeometry(DIM.W, DIM.L), basic({ map: t, transparent: true, opacity: 0, depthWrite: false }));
      mm.rotation.x = -PI / 2;
      mm.position.y = my;
      mm.renderOrder = 7;
      g.add(mm);
      return mm;
    });
    const mat = basic({ map: SV.tex(c), transparent: true, opacity: 0, depthWrite: false });
    const m = new T.Mesh(new T.PlaneGeometry(DIM.W, DIM.L), mat);
    m.rotation.x = -PI / 2;
    m.position.y = 0.0045;
    m.renderOrder = 0;
    g.add(m);
    const rings = [0, 1, 2].map((i) => {
      const rm = new T.Mesh(new T.RingGeometry(0.985, 1, 96), basic({ color: 0x9fd8cc, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
      rm.rotation.x = -PI / 2;
      rm.position.set(MAP.x, 0.008, MAP.z);
      rm.renderOrder = 1;
      g.add(rm);
      return rm;
    });
    // 戰場迷霧：歷史層裡，遠處的地面與桌椅沉進暗霧，只有自己周圍一圈看得清；四周有大片暗霧緩緩飄移。
    // 文字面板、按鈕與標籤的材質都不吃霧（fog:false），所以選項文字不受影響。
    const vc = SV.canvas(256, 256), vx = vc.getContext('2d'), vgr = vx.createRadialGradient(128, 128, 0, 128, 128, 128);
    vgr.addColorStop(0, 'rgba(6,10,16,0)'); vgr.addColorStop(0.16, 'rgba(6,10,16,0)'); vgr.addColorStop(0.4, 'rgba(6,10,16,0.62)'); vgr.addColorStop(1, 'rgba(6,10,16,0.8)');
    vx.fillStyle = vgr; vx.fillRect(0, 0, 256, 256);
    const veil = new T.Mesh(new T.PlaneGeometry(26, 26), basic({ map: SV.tex(vc), transparent: true, opacity: 0, depthWrite: false }));
    veil.rotation.x = -PI / 2;
    veil.position.y = 0.0065;
    veil.renderOrder = 0.5;
    g.add(veil);
    const bc = SV.canvas(256, 256), bx = bc.getContext('2d'), bi = bx.createImageData(256, 256);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const dd = Math.hypot(i - 128, j - 128) / 128, n = fbm(i / 38 + 5, j / 38 + 9), o = (j * 256 + i) * 4;
      bi.data[o] = 10; bi.data[o + 1] = 15; bi.data[o + 2] = 24; bi.data[o + 3] = Math.max(0, 1 - dd * dd) * Math.max(0, n - 0.25) * 560;
    }
    bx.putImageData(bi, 0, 0);
    const bankTex = SV.tex(bc);
    const banks = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * PI * 2 + r() * 0.3, rad = 8.6 + r() * 3.5;
      const bm = new T.Mesh(new T.PlaneGeometry(9 + r() * 5, 5 + r() * 3), basic({ map: bankTex, transparent: true, opacity: 0, depthWrite: false }));
      bm.position.set(Math.sin(a) * rad, 1.2 + r() * 2.2, Math.cos(a) * rad);
      bm.rotation.y = a + PI;
      bm.renderOrder = -3;
      bm.userData = { a, rad, sp: (r() - 0.5) * 0.03, ph: r() * 6 };
      g.add(bm);
      banks.push(bm);
    }
    const hd = new T.Vector3();
    let ff = 0;
    glowSubs.push((f) => { ff = SV.mode === 'ar' ? 0 : f; mat.opacity = SV.smooth(0.15, 0.8, ff); mists.forEach((mm, i) => { mm.material.opacity = ff * (i ? 0.2 : 0.34); mm.visible = !(SV.lite && i); }); veil.material.opacity = ff; banks.forEach((bm, i) => { bm.material.opacity = ff * 0.62; bm.visible = ff > 0.01 && !(SV.lite && i % 3); }); }); // 頭盔裡霧只留三分之一，減少半透明重疊
    SV.onUpdate((dt, t) => {
      if (SV.current !== 'room') return;
      SV.headPos(hd);
      veil.position.x = hd.x; veil.position.z = hd.z;
      banks.forEach((bm) => { const u = bm.userData, a = u.a + t * u.sp; bm.position.x = Math.sin(a) * u.rad; bm.position.z = Math.cos(a) * u.rad; bm.rotation.y = a + PI; bm.position.y += Math.sin(t * 0.2 + u.ph) * 0.0015; });
      mists.forEach((mm, i) => { mm.material.map.offset.set(t * (0.006 + i * 0.005), t * (0.004 - i * 0.007)); });
      rings.forEach((rm, i) => {
        const k = (t * 0.09 + i / 3) % 1;
        rm.scale.setScalar(0.6 + k * 4.2);
        rm.material.opacity = ff * (1 - k) * 0.28;
      });
    });
  }

  // ---------- 參考資料角（東牆北段）：正史出處為主體，旁及學生參與 ----------
  function buildRefs() {
    const Wp = 1800, colW = 850, c0 = SV.canvas(Wp, 2400), x = c0.getContext('2d');
    x.textBaseline = 'middle';
    x.fillStyle = '#E8C56B'; x.font = SV.font(30, 900);
    if ('letterSpacing' in x) x.letterSpacing = '8px';
    x.fillText('參考資料出處', 60, 62);
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    x.fillStyle = '#F5F1EA'; x.font = SV.font(64, 900);
    x.fillText('這些歷史，是從哪裡讀來的', 60, 134);
    x.fillStyle = '#A89C88'; x.font = SV.font(27, 700);
    x.fillText('史實與數字優先採政府出版品；以下為各事件展區與學生 NotebookLM 筆記本所依據的來源。', 60, 196);
    x.fillStyle = 'rgba(232,197,107,0.5)'; x.fillRect(60, 232, Wp - 120, 3);
    const cols = [new SV.Panel(colW, 'dark'), new SV.Panel(colW, 'dark')];
    cols.forEach((p) => { p.pad = 20; p.y = 0; });
    D.order.forEach((id, i) => {
      const e = D.events[id], p = cols[i % 2];
      p.text(dual(e.name_dual)[0], 44, { weight: 900, color: e.color.dark, lh: 1.5 });
      (D.refs[id] || []).forEach((s) => {
        const m = s.match(/^【(.+?)】(.*)$/);
        p.text(m ? m[1] : '來源', 23, { color: p.t.mute, lh: 1.5, ls: 0.1 }).text(m ? m[2] : s, 30, { lh: 1.42, indent: 0 }).gap(6);
      });
      p.gap(22);
    });
    const p3 = cols[cols[0].y <= cols[1].y ? 0 : 1];
    p3.text('教學遊戲「總督的算盤」', 44, { weight: 900, color: p3.t.accent, lh: 1.5 }).text(D.game.sources.replace(/^主要參考：/, ''), 27, { lh: 1.5, color: p3.t.sub });
    const bodyH = Math.max(cols[0].y, cols[1].y);
    cols.forEach((p, i) => x.drawImage(p.c, 0, 0, colW, p.y, 50 + i * (colW + 40), 262, colW, p.y));
    const H = 262 + bodyH + 50, c = SV.canvas(Wp, H), y = c.getContext('2d');
    SV.roundRect(y, 2, 2, Wp - 4, H - 4, 28); y.fillStyle = 'rgba(18,15,11,0.96)'; y.fill();
    y.lineWidth = 3; y.strokeStyle = 'rgba(217,164,65,0.5)'; y.stroke();
    y.drawImage(c0, 0, 0);
    let w = 1.62, h = (w * H) / Wp;
    if (h > 1.82) { w *= 1.82 / h; h = 1.82; }
    const main = SV.panelMesh(c, w);
    main.position.set(hx - 0.075, 1.0 + h / 2 + 0.03, DIM.refsZ);
    main.rotation.y = -PI / 2;

    const sp = new SV.Panel(700, 'paper');
    sp.tag('旁及：學生的參與').gap(4).title('學生做了什麼', 56).rule()
      .text('114 學年「多元文化與文學」課程，學生以上列來源建立 NotebookLM 筆記本，讀史料、畫心智圖、寫三句話。', 31)
      .gap(10)
      .text(`NotebookLM 筆記本　${D.meta.notebook_count} 本\n心智圖　${D.meta.mindmap_count} 張、資訊圖　${D.meta.infographic_count} 張\n開展前審查會　${D.meta.reviewers} 位學生審稿人（${rocDate(D.meta.review_date)}）`, 31, { weight: 900, lh: 1.7 })
      .gap(10)
      .text('展間裡的學生文字出自事件理解卡與審查會問卷，輕修錯字，不改原意；只標科別與屏蔽後的姓名。', 28, { color: sp.t.sub })
      .rule().label('AI 生成內容')
      .text('AI 初稿、NotebookLM 口述導覽、水墨地景與太魯閣山景皆為 AI 生成，展間內逐一標示，不作為史實依據。', 28, { color: sp.t.sub })
      .label('其他').text('立體地形高程：Terrain Tiles（AWS Open Data，含 SRTM）。縣界：g0v/twgeojson（CC0）。字型：Noto Serif TC（SIL OFL）。環境錄音（海浪、溪水、山風、蟲鳴）：Freesound 上的 CC0 實地錄音，非花蓮當地錄製，上傳者為 Alex_hears_things、SoundsLikeYukon、Partiels、TRP。', 24, { color: sp.t.mute });
    const sc = sp.finish();
    let sw = 0.62, sh = (sw * sc.height) / sc.width;
    if (sh > 1.82) { sw *= 1.82 / sh; sh = 1.82; }
    const side = SV.panelMesh(sc, sw);
    side.position.set(hx - 0.075, 1.0 + sh / 2 + 0.03, DIM.refsZ - w / 2 - 0.07 - sw / 2);
    side.rotation.y = -PI / 2;
    const grp = new T.Group();
    grp.add(main, side);
    SV.hot(grp, '參考資料出處', () => SV.gotoStop(SV.stops.find((s) => s.id === 'refs')));
    g.add(grp);
    room.pick.push(grp);
  }

  // ---------- 入口展覽說明 ----------
  let signItem = null;
  function signPanel() {
    const p = new SV.Panel(1000, 'dark');
    p.tag('國立花蓮高商・資訊館 403 敘原基地')
      .gap(6).title(D.meta.title, 108)
      .text('花東縱谷四個原住民族重大歷史事件', 34, { color: p.t.accent, weight: 900, ls: 0.06 })
      .gap(14)
      .text('「多元文化與文學」課程的學生用 NotebookLM 讀史料，審查 AI 寫的初稿，再把它改寫成自己的三句話。這間教室把他們的成果放回縱谷的地圖與時間裡。', 30, { color: p.t.sub })
      .gap(16)
      .text('下次經過靜浦、吉安、太魯閣口，或望向拉庫拉庫溪的山，你不會再什麼都看不到。', 33, { weight: 900, bar: p.t.accent, indent: 30 })
      .gap(10).rule()
      .label(`走進教室之前（${D.meta.reviewers} 位學生審稿人）`)
      .bars(D.prior.map((r) => ({ label: r.label, count: r.count, win: r.count === Math.max.apply(null, D.prior.map((q) => q.count)) })), D.meta.reviewers, { px: 28, unit: '人' })
      .rule()
      .label('參觀動線')
      .text('第一幕　AI 初稿（未經審查）\n第二幕　審稿桌（玻璃白板）\n第三幕　修訂後的展間（走進故事牆的畫）', 30, { lh: 1.7 })
      .gap(12)
      .text('水墨地景為 AI 生成圖像，非歷史影像；AI 生成文字一律標示，不視為史實。教室的尺寸依 114 學年度原住民族學習場域計畫的工程圖說，牆面與桌子配置依 115 年 12 月的現場照片重建；家具位置為目測，非測量值。', 23, { color: p.t.mute });
    return p.finish();
  }
  function buildSign() {
    const m = SV.panelMesh(signPanel(), 1.28);
    const h = m.userData.h;
    const grp = new T.Group();
    // 立在入口走道上，面向剛進門的人
    const S = DIM.sign, cy = Math.max(1.42, h / 2 + 0.3), wood = new T.MeshStandardMaterial({ color: 0x1c1814, roughness: 0.6 });
    grp.position.set(S.x, cy, S.z);
    grp.rotation.y = S.ry;
    const back = new T.Mesh(new T.BoxGeometry(1.32, h + 0.04, 0.03), wood);
    back.position.z = -0.022;
    grp.add(m, back);
    [-0.5, 0.5].forEach((dx) => {
      const post = new T.Mesh(new T.BoxGeometry(0.05, cy, 0.04), wood), foot = new T.Mesh(new T.BoxGeometry(0.06, 0.03, 0.46), wood);
      post.position.set(dx, -cy / 2, -0.055); foot.position.set(dx, 0.015 - cy, -0.04);
      grp.add(post, foot);
    });
    signItem = { redo: () => ({ cv: signPanel() }), cv: m.material.map.image, w: 1.28, h, cy, x: S.x, z: S.z, ry: S.ry };
    SV.hot(grp, '展覽說明：這間教室在說什麼', () => SV.gotoStop(SV.stops.find((s) => s.id === 'intro')));
    g.add(grp);
    room.pick.push(grp);
  }

  // ---------- 縱谷地圖（地板）----------
  const K = 2.9, LAT0 = 23.734, LNG0 = 121.38, COS = Math.cos((LAT0 * PI) / 180);
  const proj = (lng, lat) => [(lng - LNG0) * COS * K, -(lat - LAT0) * K];
  const beacons = {};
  let active = null, cardHolder, cardInfo = null;

  function buildMap() {
    const root = (SV.mapRoot = new T.Group());
    root.position.set(MAP.x, 0, MAP.z);
    g.add(root);

    const shape = new T.Shape();
    D.outline.forEach((p, i) => {
      const a = proj(p[0], p[1]);
      if (i) shape.lineTo(a[0], -a[1]); else shape.moveTo(a[0], -a[1]);
    });
    const geo = new T.ShapeGeometry(shape);
    geo.computeBoundingBox();
    const bb = geo.boundingBox, uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));

    // 填色：抽象水墨流線（不假造地形）
    const fc = SV.canvas(512, 904), fx = fc.getContext('2d');
    fx.fillStyle = '#efe7d6'; fx.fillRect(0, 0, 512, 904);
    const im = SV.imgs.divider_water;
    if (im) { fx.save(); fx.translate(512, 0); fx.rotate(PI / 2); fx.drawImage(im, 0, 0, 904, 512); fx.restore(); }
    const mapMat = basic({ map: SV.tex(fc), transparent: true, opacity: 0.4, depthWrite: false });
    const mapMesh = new T.Mesh(geo, mapMat);
    mapMesh.rotation.x = -PI / 2;
    mapMesh.position.y = 0.012;
    mapMesh.renderOrder = 2;

    // 有高程資料時，改成立體地形：暈渲圖貼在依實際高度起伏的網格上（高度放大，方便看出縱谷與兩側山脈）
    let heightAt = () => 0;
    const RL = D.relief, hmI = SV.imgs.relief_height, colI = SV.imgs.relief_color;
    if (RL && hmI && colI) {
      const a0 = proj(RL.bbox[0], RL.bbox[3]), a1 = proj(RL.bbox[2], RL.bbox[1]); // 西北角、東南角
      const tw = a1[0] - a0[0], td = a1[1] - a0[1], NX = 110, NZ = Math.round((110 * td) / tw);
      const hc = SV.canvas(NX + 1, NZ + 1), hx2 = hc.getContext('2d', { willReadFrequently: true });
      hx2.drawImage(hmI, 0, 0, NX + 1, NZ + 1);
      const hd = hx2.getImageData(0, 0, NX + 1, NZ + 1).data;
      const EX = 2.6, kk = (RL.hmax / 255 / 111000) * K * EX;
      const tg = new T.PlaneGeometry(tw, td, NX, NZ);
      tg.rotateX(-PI / 2);
      const tp = tg.attributes.position;
      for (let i = 0; i < tp.count; i++) tp.setY(i, hd[i * 4] * kk);
      tg.translate(a0[0] + tw / 2, 0, a0[1] + td / 2);
      const cw = 760, chh = Math.round((760 * td) / tw), cc = SV.canvas(cw, chh), cx = cc.getContext('2d');
      cx.beginPath();
      D.outline.forEach((p, i) => { const a = proj(p[0], p[1]), X = ((a[0] - a0[0]) / tw) * cw, Y = ((a[1] - a0[1]) / td) * chh; if (i) cx.lineTo(X, Y); else cx.moveTo(X, Y); });
      cx.closePath(); cx.clip();
      cx.drawImage(colI, 0, 0, cw, chh);
      mapMesh.geometry.dispose();
      mapMesh.geometry = tg;
      mapMesh.rotation.x = 0;
      mapMat.map.dispose();
      mapMat.map = SV.tex(cc);
      mapMat.alphaTest = 0.3;
      mapMat.depthWrite = true;
      heightAt = (lx, lz) => {
        const i = Math.round(((lx - a0[0]) / tw) * NX), j = Math.round(((lz - a0[1]) / td) * NZ);
        return i < 0 || j < 0 || i > NX || j > NZ ? 0 : hd[(j * (NX + 1) + i) * 4] * kk;
      };
      // 縣界切面補一圈側牆，免得山區邊緣像一張浮起來的紙
      const sv = [], si = [];
      D.outline.forEach((p, i) => { const a = proj(p[0], p[1]); sv.push(a[0], 0, a[1], a[0], heightAt(a[0], a[1]) + 0.012, a[1]); });
      const np2 = D.outline.length;
      for (let i = 0; i < np2; i++) { const j = (i + 1) % np2; si.push(i * 2, j * 2, i * 2 + 1, j * 2, j * 2 + 1, i * 2 + 1); }
      const sg = new T.BufferGeometry();
      sg.setAttribute('position', new T.Float32BufferAttribute(sv, 3));
      sg.setIndex(si);
      const skirt = new T.Mesh(sg, basic({ color: 0x4a4034, side: T.DoubleSide, transparent: true }));
      skirt.position.y = 0.002;
      root.add(skirt);
      glowSubs.push((f) => { skirt.material.opacity = 0.7 + 0.3 * f; });
    }

    const under = new T.Mesh(new T.PlaneGeometry(4.2, 5.6), basic({ map: SV.radialTex('rgba(0,0,0,0.7)', 'rgba(0,0,0,0)'), transparent: true, opacity: 0, depthWrite: false }));
    under.rotation.x = -PI / 2;
    under.position.y = 0.009;
    under.renderOrder = 1;

    const pts = D.outline.map((p) => { const a = proj(p[0], p[1]); return new T.Vector3(a[0], 0.016, a[1]); });
    const lineMat = new T.LineBasicMaterial({ color: 0xd9a441, transparent: true, opacity: 0.5, toneMapped: false });
    const line = new T.LineLoop(new T.BufferGeometry().setFromPoints(pts), lineMat);
    line.renderOrder = 3;
    root.add(under, mapMesh, line);

    // 圖說與指北
    const cap = new SV.Panel(900, 'dark');
    cap.text('花蓮縣立體地形・四個事件的代表位置', 40, { weight: 900 }).text('地形依實際高程製作，高度放大 2.6 倍；以今日縣界為範圍，事件的範圍遠大於一個點　↑ 北（朝窗）', 25, { color: cap.t.mute }).text('高程資料：Terrain Tiles（AWS Open Data，含 SRTM）', 21, { color: cap.t.mute });
    const capMesh = SV.panelMesh(cap.finish({ topBar: false, bg: 'rgba(14,11,8,0.6)' }), 1.15);
    const capG = new T.Group();
    capG.position.set(1.05, 0.014, 1.25);
    capG.rotation.y = PI / 2;
    capMesh.rotation.x = -PI / 2;
    capG.add(capMesh);
    root.add(capG);

    decorate(root, mapMat, line);
    const colTex = SV.vertTex([[0, 'rgba(255,255,255,0)'], [0.55, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0.95)']]);
    const labelY = { truku: 1.32, cikasuan: 0.92, cepo: 1.12, dafen: 1.12 };
    cardHolder = new T.Group();
    root.add(cardHolder);
    room.pick.push(cardHolder);
    SV.ar.pick.push(cardHolder);

    D.order.forEach((id) => {
      const e = D.events[id], a = proj(e.lng, e.lat), col = new T.Color(e.color.dark);
      const b = new T.Group();
      b.position.set(a[0], heightAt(a[0], a[1]), a[1]);
      const ring = new T.Mesh(new T.RingGeometry(0.075, 0.105, 40), basic({ color: col, transparent: true, depthWrite: false }));
      const dot = new T.Mesh(new T.CircleGeometry(0.042, 24), basic({ color: col, transparent: true, depthWrite: false }));
      const pulse = new T.Mesh(new T.RingGeometry(0.105, 0.118, 40), basic({ color: col, transparent: true, depthWrite: false }));
      [ring, dot, pulse].forEach((m, i) => { m.rotation.x = -PI / 2; m.position.y = 0.02 + i * 0.001; m.renderOrder = 4; b.add(m); });
      const colMat = basic({ map: colTex, color: col.clone().multiplyScalar(1.7), transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending });
      const column = new T.Mesh(new T.CylinderGeometry(0.014, 0.05, 0.86, 16, 1, true), colMat);
      column.position.y = 0.45;
      column.renderOrder = 5;
      b.add(column);

      // 標籤依審查會決議雙名並列：族語名在上、漢名與年代在下
      const LH = e.native ? 200 : 150;
      const lc = SV.canvas(560, LH), lx = lc.getContext('2d');
      SV.roundRect(lx, 4, 4, 552, LH - 8, e.native ? 44 : 71);
      lx.fillStyle = 'rgba(14,11,8,0.9)'; lx.fill();
      lx.lineWidth = 5; lx.strokeStyle = e.color.dark; lx.stroke();
      lx.textBaseline = 'middle';
      if (e.native) { lx.fillStyle = e.color.dark; lx.font = SV.font(40, 900); lx.fillText(e.native, 44, 58); }
      const ly = e.native ? 132 : 80;
      lx.fillStyle = '#F5F1EA'; lx.font = SV.font(58, 900);
      lx.fillText(e.short, 44, ly);
      const nw = lx.measureText(e.short).width;
      lx.fillStyle = e.color.dark; lx.font = SV.font(36, 700);
      lx.fillText(e.years.replace('-', '–'), 44 + nw + 22, ly + 4);
      const label = SV.panelMesh(lc, 0.6);
      label.position.y = labelY[id];
      label.material.depthWrite = false;
      label.renderOrder = 6;
      b.add(label);

      const hit = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 1.5, 10), basic({ visible: false }));
      hit.position.y = 0.75;
      SV.hot(hit, `${e.label}（${e.years.replace('-', '–')}）：看事件簡介`, () => selectEvent(id));
      b.add(hit);
      root.add(b);
      room.pick.push(hit);
      SV.ar.pick.push(hit);
      beacons[id] = { e, group: b, ring, dot, pulse, column, colMat, label, lx: a[0], lz: a[1], threadMat: null };
    });

    // 從事件發生地牽到故事牆上那幅畫的線
    D.order.forEach((id, i) => {
      const b = beacons[id], pz = DIM.paintZ[i];
      const mat = basic({ color: new T.Color(b.e.color.dark), transparent: true, opacity: 0.2, depthWrite: false });
      b.threadMat = mat;
      const wx = MAP.x + b.lx, wz = MAP.z + b.lz;
      const path = [[wx - 0.11, wz], [-3.75, wz], [-4.75, pz], [-hx + 0.012, pz]];
      b.path = path;
      b.pz = pz;
      for (let k = 0; k < path.length - 1; k++) {
        const A = path[k], B = path[k + 1], dx = B[0] - A[0], dz = B[1] - A[1], len = Math.hypot(dx, dz);
        const m = new T.Mesh(new T.BoxGeometry(len + 0.02, 0.004, 0.022), mat);
        m.position.set((A[0] + B[0]) / 2, 0.015, (A[1] + B[1]) / 2);
        m.rotation.y = -Math.atan2(dz, dx);
        m.renderOrder = 3;
        g.add(m);
      }
      const upLine = new T.Mesh(new T.BoxGeometry(0.006, 1.38, 0.022), mat);
      upLine.position.set(-hx + 0.014, 0.69, pz);
      g.add(upLine);
    });

    glowSubs.push((f) => {
      const ar = SV.mode === 'ar';
      mapMat.opacity = 0.72 + 0.28 * f;
      under.material.opacity = ar ? 0 : 0.85 * f;
      lineMat.opacity = 0.45 + 0.55 * f;
      capMesh.material.opacity = ar ? 0 : 0.25 + 0.75 * f;
      D.order.forEach((id, bi) => {
        const b = beacons[id], dim = active && active !== id ? 0.4 : 1;
        b.rise = ar ? 1 : SV.smooth(0.22 + bi * 0.13, 0.58 + bi * 0.13, f); // 暗下來時光柱由北到南依序升起
        b.colMat.opacity = (0.25 + 0.75 * f) * dim;
        b.threadMat.opacity = (0.2 + 0.8 * f) * (active ? (active === id ? 1 : 0.25) : 0.75);
      });
    });

    const head = new T.Vector3(), wp = new T.Vector3();
    SV.onUpdate((dt, t) => {
      if (SV.current !== 'room' && SV.mode !== 'ar') return;
      SV.headPos(head);
      D.order.forEach((id, i) => {
        const b = beacons[id];
        const k = (t * 0.45 + i * 0.25) % 1;
        b.pulse.scale.setScalar(1 + k * 2.2);
        b.pulse.material.opacity = (1 - k) * 0.8;
        b.label.getWorldPosition(wp);
        b.label.rotation.y = Math.atan2(head.x - wp.x, head.z - wp.z);
        const rs = Math.max(0.001, (b.rise == null ? 1 : b.rise) * (1 + Math.sin(t * 1.3 + i) * 0.04));
        b.column.scale.y = rs;
        b.column.position.y = 0.02 + 0.43 * rs;
        b.label.material.opacity = b.rise == null ? 1 : SV.smooth(0.5, 1, b.rise);
      });
      if (cardInfo) {
        cardHolder.lookAt(head); // 連俯仰一起面向觀眾，低頭看地圖時也讀得到
      }
    });
  }

  // 地圖上的流動：等高線在地形上緩緩上移；光點沿著引導線從事件發生地流向故事牆
  function decorate(root, mapMat) {
    const un = { uF: { value: 0 }, uT: SV.clock };
    mapMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, un);
      sh.vertexShader = 'varying vec3 vMp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMp = position;');
      sh.fragmentShader = 'varying vec3 vMp; uniform float uF, uT;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float ch = vMp.y * 13.0 - uT * 0.05, cl = abs(fract(ch) - 0.5), cw = fwidth(ch);
        float contour = smoothstep(cw * 1.6, cw * 0.3, cl) * smoothstep(0.004, 0.03, vMp.y) * (1.0 - smoothstep(0.12, 0.4, cw));
        diffuseColor.rgb += vec3(0.95, 0.72, 0.36) * contour * 0.3 * uF;`);
    };
    const N = 9, cnt = N * 4, pos = new Float32Array(cnt * 3), colr = new Float32Array(cnt * 3), geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(colr, 3));
    const pm = new T.PointsMaterial({ size: 0.075, map: SV.radialTex('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64), vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, fog: false });
    const pts = new T.Points(geo, pm);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    g.add(pts);
    glowSubs.push((f) => { un.uF.value = f; pm.opacity = SV.mode === 'ar' ? 0 : SV.smooth(0.4, 1, f); pts.visible = pm.opacity > 0.01; });
    const p = new T.Vector3(), c = new T.Color();
    let lines = null;
    SV.onUpdate((dt, t) => {
      if (!pts.visible || SV.current !== 'room' || !beacons.cepo || !beacons.cepo.path) return;
      if (!lines) lines = D.order.map((id) => { const b = beacons[id], l = b.path.map((q) => new T.Vector3(q[0], 0.03, q[1])); l.push(new T.Vector3(-hx + 0.03, DIM.paintY - DIM.paintS / 2, b.pz)); return l; });
      lines.forEach((l, i) => {
        const id = D.order[i], dim = active && active !== id ? 0.15 : 1;
        for (let k = 0; k < N; k++) {
          const head = k % 3 === 0 ? 0 : k % 3 === 1 ? 0.012 : 0.024, u = (((t * 0.07 + i * 0.21 + Math.floor(k / 3) / 3 - head) % 1) + 1) % 1; // 三組光點，各拖兩點尾巴
          along(l, u, p);
          const j = i * N + k, w = (k % 3 === 0 ? 1.9 : k % 3 === 1 ? 1 : 0.5) * Math.sin(Math.min(1, u * 8) * PI / 2) * dim;
          pos[j * 3] = p.x; pos[j * 3 + 1] = p.y; pos[j * 3 + 2] = p.z;
          c.set(D.events[id].color.dark);
          colr[j * 3] = c.r * w; colr[j * 3 + 1] = c.g * w; colr[j * 3 + 2] = c.b * w;
        }
      });
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    });
  }

  function closeCard() {
    if (!cardInfo) return;
    while (cardHolder.children.length) { const c = cardHolder.children[0]; cardHolder.remove(c); SV.disposeTree(c); }
    cardInfo = null;
    active = null;
    SV.setGlow(room.dusk);
  }
  SV.closeCard = closeCard;

  function selectEvent(id) {
    if (active === id) return closeCard();
    closeCard();
    active = id;
    const b = beacons[id], e = b.e, ar = SV.mode === 'ar';
    const p = new SV.Panel(900, 'dark', e.color.dark);
    const nm = dual(e.name_dual);
    p.tag(e.ethnic).gap(4).title(nm[0], 62);
    if (nm[1]) p.text(nm[1], 40, { color: e.color.dark, weight: 900 });
    p.text(`${e.years.replace('-', '–')}｜${e.place}`, 27, { color: p.t.mute })
      .rule()
      .text(e.tagline, 33, { weight: 900, lh: 1.6 })
      .gap(12)
      .text(e.name_note, 26, { color: p.t.sub });
    if (!ar) p.gap(118);
    const m = SV.panelMesh(p.finish(), 1.15);
    const h = m.userData.h;
    SV.hot(m, '點一下收起簡介', closeCard);
    cardHolder.add(m);
    if (!ar) {
      const btn = SV.panelMesh(pill('走進這幅畫的展間　→', e.color.light), 0.78);
      btn.position.set(0, -h / 2 + 0.16, 0.012);
      SV.hot(btn, `走進〈${e.short}〉的展間`, () => enterChamber(id));
      cardHolder.add(btn);
    }
    // 卡片浮在事件發生地上方；人站太近時往外推開
    let cx = b.lx, cz = b.lz;
    if (!ar) {
      const head = SV.headPos();
      const wx = MAP.x + cx, wz = MAP.z + cz;
      let dx = wx - head.x, dz = wz - head.z;
      const d = Math.hypot(dx, dz);
      // 卡片固定浮在人前方約兩公尺：太遠拉近、太近推開
      if (d < 1.7 || d > 2.3) {
        if (d < 0.05) { const yaw = SV.headYaw(); dx = -Math.sin(yaw); dz = -Math.cos(yaw); } else { dx /= d; dz /= d; }
        const r = d < 1.7 ? 1.7 : 2.1;
        cx = head.x + dx * r - MAP.x;
        cz = head.z + dz * r - MAP.z;
      }
    }
    const low = SV.mode === 'screen' ? Math.max(1.12, h / 2 + 0.3) : Math.max(1.4, h / 2 + 0.5);
    cardHolder.position.set(cx, ar ? Math.max(1.5, h / 2 + 0.55) : low, cz);
    cardInfo = { id };
    SV.setGlow(SV.mode === 'ar' ? 1 : room.dusk);
  }

  // 走進畫裡：光點先沿著地上的引導線領路，鏡頭跟著走到畫前，再被拉進畫中
  const wrapPi = (a) => ((((a + PI) % (PI * 2)) + PI * 2) % (PI * 2)) - PI;
  function along(pts, k, out) {
    let total = 0;
    const seg = [];
    for (let i = 0; i < pts.length - 1; i++) { const d = pts[i].distanceTo(pts[i + 1]); seg.push(d); total += d; }
    let want = Math.min(1, Math.max(0, k)) * total;
    for (let i = 0; i < seg.length; i++) {
      if (want <= seg[i] || i === seg.length - 1) return out.lerpVectors(pts[i], pts[i + 1], seg[i] ? Math.min(1, want / seg[i]) : 1);
      want -= seg[i];
    }
    return out.copy(pts[pts.length - 1]);
  }
  function enterChamber(id) {
    closeCard();
    if (SV.st.busy || SV.mode === 'ar') return; // AR 裡不離開現場
    const b = beacons[id], col = new T.Color(b.e.color.dark), pz = b.pz, xr = SV.mode !== 'screen';
    const pulse = new T.Mesh(new T.SphereGeometry(0.06, 16, 12), basic({ color: col }));
    const halo = new T.Mesh(new T.PlaneGeometry(0.8, 0.8), basic({ map: SV.radialTex('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'), color: col, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    halo.rotation.x = -PI / 2;
    pulse.add(halo);
    g.add(pulse);
    const line = b.path.map((p) => new T.Vector3(p[0], 0.07, p[1]));
    line.push(new T.Vector3(-hx + 0.06, DIM.paintY - DIM.paintS / 2, pz));
    const head = SV.headPos(), STAND = -hx + 1.35;
    const cam = [new T.Vector3(head.x, 0, head.z)];
    if (head.x > STAND + 0.3) cam.push(new T.Vector3(STAND, 0, b.path[1][1]));
    cam.push(new T.Vector3(STAND, 0, pz));
    let total = 0;
    for (let i = 0; i < cam.length - 1; i++) total += cam[i].distanceTo(cam[i + 1]);
    const dur = xr ? 1.4 : Math.min(3.4, Math.max(1.4, total * 0.44));
    active = id;
    SV.setGlow(room.dusk);
    SV.st.busy = true;
    const tp = new T.Vector3(), tc = new T.Vector3();
    let lastRip = -1;
    SV.tween(dur, (k, raw) => {
      along(line, raw * 1.3, tp);
      pulse.position.copy(tp);
      if (raw - lastRip > 0.1 && tp.y < 0.1) { lastRip = raw; SV.ripple(tp, col.getHex()); }
      if (xr) return;
      along(cam, k, tc);
      SV.rig.position.x = tc.x;
      SV.rig.position.z = tc.z;
      const face = SV.smooth(0.72, 1, k); // 前段看著光點，最後轉正面向畫
      SV.st.yaw += wrapPi(SV.yawTo(tc.x, tc.z, tp.x, tp.z) - SV.st.yaw) * 0.1 * (1 - face);
      SV.st.yaw += wrapPi(PI / 2 - SV.st.yaw) * 0.22 * face;
      SV.st.pitch += ((k < 0.72 ? -0.24 : 0.14) - SV.st.pitch) * 0.08;
    }, () => {
      g.remove(pulse);
      SV.disposeTree(pulse);
      active = null;
      SV.setGlow(room.dusk);
      SV.st.busy = false;
      if (xr) return SV.enterWorld(id);
      SV.st.yaw += wrapPi(PI / 2 - SV.st.yaw);
      const x0 = SV.rig.position.x;
      SV.tween(0.62, (k) => { SV.rig.position.x = x0 - 1.05 * k * k; SV.setFovMul(1 + 0.55 * k * k); });
      SV.tween(0.2, () => {}, () => SV.enterWorld(id));
    });
  }

  // ---------- 時間軸（地板）----------
  function buildTimeline() {
    const Wp = 1700, Hp = 780, c = SV.canvas(Wp, Hp), x = c.getContext('2d');
    SV.roundRect(x, 6, 6, Wp - 12, Hp - 12, 40);
    x.fillStyle = 'rgba(14,11,8,0.66)'; x.fill();
    x.textBaseline = 'middle';
    x.fillStyle = '#F5F1EA'; x.font = SV.font(60, 900);
    x.fillText('同一條縱谷，五十六年', 80, 86);
    x.fillStyle = '#A89C88'; x.font = SV.font(30, 700);
    x.fillText('1877 — 1933　從清帝國到日本殖民，四個事件前後五十六年', 80, 146);
    const x0 = 120, x1 = 1580, X = (y) => x0 + ((y - 1870) / 70) * (x1 - x0);
    const top = 196, bot = 660;
    x.fillStyle = 'rgba(255,255,255,0.035)'; x.fillRect(X(1874), top, X(1895) - X(1874), bot - top);
    x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(X(1895), top, X(1940) - X(1895), bot - top);
    x.fillStyle = '#A89C88'; x.font = SV.font(27, 700);
    x.fillText('1874 起　清帝國進入後山', X(1874) + 16, top + 26);
    x.fillText('1895 起　日本殖民統治', X(1895) + 16, top + 26);
    x.strokeStyle = 'rgba(216,208,192,0.5)'; x.lineWidth = 2; x.setLineDash([8, 8]);
    x.beginPath(); x.moveTo(X(1895), top); x.lineTo(X(1895), bot); x.stroke(); x.setLineDash([]);
    x.strokeStyle = 'rgba(216,208,192,0.75)'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(x0, bot); x.lineTo(x1, bot); x.stroke();
    x.font = SV.font(28, 700); x.textAlign = 'center';
    for (let y = 1870; y <= 1940; y += 10) {
      x.fillStyle = 'rgba(216,208,192,0.75)'; x.fillRect(X(y) - 1.5, bot, 3, 14);
      x.fillStyle = '#D8D0C0'; x.fillText(String(y), X(y), bot + 44);
    }
    x.textAlign = 'left';
    const rows = D.order.map((id) => D.events[id]).sort((a, b) => a.y0 - b.y0 || a.y1 - b.y1);
    rows.forEach((e, i) => {
      const y = 262 + i * 96, a = X(e.y0), b = Math.max(a + 30, X(e.y1));
      x.fillStyle = e.color.dark;
      SV.roundRect(x, a, y, b - a, 46, 23); x.fill();
      const text = `${e.label}　${e.years.replace('-', '–')}`;
      x.font = SV.font(38, 900);
      const tw = x.measureText(text).width;
      x.fillStyle = '#F5F1EA';
      if (b + 20 + tw < x1) x.fillText(text, b + 20, y + 25);
      else { x.textAlign = 'right'; x.fillText(text, a - 20, y + 25); x.textAlign = 'left'; }
    });
    const mat = basic({ map: SV.tex(c), transparent: true, opacity: 0, depthWrite: false });
    const m = new T.Mesh(new T.PlaneGeometry(3.4, (3.4 * Hp) / Wp), mat);
    m.rotation.x = -PI / 2;
    m.renderOrder = 2;
    const grp = new T.Group();
    grp.position.set(2.05, 0.013, MAP.z);
    grp.rotation.y = PI / 2; // 站在白板前、面向故事牆時是正的
    grp.add(m);
    g.add(grp);
    glowSubs.push((f) => { mat.opacity = f; });
  }

  // ---------- 故事牆：四幅畫，每一幅是一個展間的入口 ----------
  function buildWall() {
    const frameMat = new T.MeshStandardMaterial({ color: 0x1c1814, roughness: 0.5 });
    const haloTex = SV.radialTex('rgba(255,224,170,0.85)', 'rgba(255,224,170,0)');
    const halos = [];
    D.order.forEach((id, i) => {
      const e = D.events[id], z = DIM.paintZ[i];
      const grp = new T.Group();
      grp.position.set(-hx + 0.02, DIM.paintY, z);
      grp.rotation.y = PI / 2;
      const halo = new T.Mesh(new T.PlaneGeometry(2.3, 2.6), basic({ map: haloTex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
      halo.position.set(0, 0.1, 0.004);
      halos.push(halo);
      const frame = new T.Mesh(new T.BoxGeometry(DIM.paintS + 0.08, DIM.paintS + 0.08, 0.04), frameMat);
      frame.position.z = 0.02;
      const pic = new T.Mesh(new T.PlaneGeometry(DIM.paintS, DIM.paintS), SV.livePic(SV.imgs[e.image], 0.45));
      pic.position.z = 0.042;
      const edge = new T.Mesh(new T.BoxGeometry(DIM.paintS + 0.08, 0.03, 0.045), basic({ color: new T.Color(e.color.light) }));
      edge.position.set(0, -(DIM.paintS + 0.08) / 2 - 0.015, 0.022);
      const cp = new SV.Panel(900, 'dark', e.color.dark);
      const nm = dual(e.name_dual);
      cp.text(nm[0], 52, { weight: 900, lh: 1.3 });
      if (nm[1]) cp.text(nm[1], 34, { color: e.color.dark, weight: 900, lh: 1.4 });
      cp.text(`${e.years.replace('-', '–')}｜${e.ethnic}`, 27, { color: cp.t.mute });
      const cap = SV.panelMesh(cp.finish({ tail: 0.5 }), 1.0);
      cap.position.set(0, (DIM.paintS + 0.08) / 2 + 0.04 + cap.userData.h / 2, 0.02);
      grp.add(halo, frame, pic, edge, cap);
      SV.hot(grp, `走進〈${e.label}〉的展間`, () => enterChamber(id));
      grp.userData.hot.grow = grp;
      g.add(grp);
      room.pick.push(grp);
    });
    const np = new SV.Panel(700, 'dark');
    np.text('故事牆', 60, { weight: 900 }).text('四幅水墨地景為 AI 生成圖像，非歷史影像。由北到南排列，地上的線牽回事件的發生地。點畫走進展間。', 30, { color: np.t.sub });
    const note = SV.panelMesh(np.finish(), 0.92);
    note.position.set(-hx + 0.02, 2.42, -4.5);
    note.rotation.y = PI / 2;
    g.add(note);
    glowSubs.push((f) => halos.forEach((h) => (h.material.opacity = 0.55 * f)));
  }

  // ---------- 西牆南段：設計圖上的山形意象海報 ----------
  function buildPoster() {
    const ppm = 400, Wm = 2.6, Hm = 2.4, c = SV.canvas(Wm * ppm, Hm * ppm), x = c.getContext('2d');
    const poly = (inset) => {
      const s = 1 - inset / 1.2, cx = 1.3, cy = 1.15;
      const pts = [[0, 0], [2.6, 0], [2.6, 1.25], [1.3, 2.38], [0, 1.25]].map((p) => [cx + (p[0] - cx) * s, cy + (p[1] - cy) * s]);
      x.beginPath();
      pts.forEach((p, i) => (i ? x.lineTo(p[0] * ppm, (Hm - p[1]) * ppm) : x.moveTo(p[0] * ppm, (Hm - p[1]) * ppm)));
      x.closePath();
    };
    poly(0); x.fillStyle = '#c8322f'; x.fill();
    poly(0.045); x.fillStyle = '#f4f2ec'; x.fill();
    poly(0.09); x.fillStyle = '#131110'; x.fill();
    x.save(); poly(0.09); x.clip();
    const im = SV.imgs.hero_valley;
    if (im) { x.globalAlpha = 0.5; x.drawImage(im, 0, 0, im.width, im.height, -0.3 * ppm, 0.9 * ppm, 3.2 * ppm, (3.2 * ppm * im.height) / im.width); x.globalAlpha = 1; }
    const gr = x.createLinearGradient(0, 0.9 * ppm, 0, Hm * ppm);
    gr.addColorStop(0, 'rgba(19,17,16,0.15)'); gr.addColorStop(0.55, 'rgba(19,17,16,0.55)'); gr.addColorStop(1, 'rgba(19,17,16,0.96)');
    x.fillStyle = gr; x.fillRect(0, 0, c.width, c.height);
    x.restore();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#F5F1EA'; x.font = SV.font(150, 900);
    if ('letterSpacing' in x) x.letterSpacing = '14px';
    x.fillText('縱谷無言', c.width / 2 + 7, 1.72 * ppm);
    x.fillStyle = '#E8C56B'; x.font = SV.font(46, 700);
    if ('letterSpacing' in x) x.letterSpacing = '20px';
    x.fillText('敘原基地', c.width / 2 + 10, 2.02 * ppm);
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    x.fillStyle = '#A89C88'; x.font = SV.font(30, 700);
    x.fillText('國立花蓮高商・資訊館 403', c.width / 2, 2.2 * ppm);
    const m = SV.panelMesh(c, Wm);
    m.position.set(-hx + 0.016, Hm / 2, 4.2);
    m.rotation.y = PI / 2;
    g.add(m);
  }

  // ---------- 玻璃白板：第二幕審稿桌 ----------
  function buildBoard() {
    const Wp = 2400, Hp = 960, c = SV.canvas(Wp, Hp), x = c.getContext('2d');
    x.fillStyle = '#e9f3ee'; x.fillRect(0, 0, Wp, Hp); // 玻璃白板自己發亮，暗下來也讀得到
    x.textBaseline = 'middle';
    x.fillStyle = '#1E2424'; x.font = SV.font(62, 900);
    x.fillText('第二幕・審稿桌', 70, 78);
    x.fillStyle = '#6C7878'; x.font = SV.font(31, 700); x.textAlign = 'right';
    x.fillText(`${rocDate(D.meta.review_date)}　開展前審查會　${D.meta.reviewers} 位學生審稿人`, Wp - 70, 82);
    x.textAlign = 'left';
    x.fillStyle = '#C73E3A'; x.fillRect(70, 128, Wp - 140, 5);
    const colW = 740, top = 160, avail = Hp - top - 24;
    D.votes.forEach((v, i) => {
      const PW = 450; // 以較窄的版面排版再放大，字才夠大
      const p = new SV.Panel(PW, 'glass');
      p.pad = 18; p.y = 8;
      p.text(`表決 ${i + 1}`, 30, { color: p.t.accent, weight: 900, ls: 0.2 })
        .text(v.question, 50, { weight: 900, lh: 1.36 })
        .gap(14)
        .bars(v.options, D.meta.reviewers, { px: 36 })
        .gap(6)
        .text(v.verdict, 31, { color: p.t.sub, bar: p.t.accent, indent: 26, lh: 1.5 });
      const s = Math.min(colW / PW, avail / p.y);
      x.drawImage(p.c, 0, 0, PW, p.y, 70 + i * (colW + 20), top, PW * s, p.y * s);
    });
    const m = SV.panelMesh(c, 3.0);
    m.position.set(hx - 0.085, DIM.boardY, DIM.boardZ);
    m.rotation.y = -PI / 2;
    SV.hot(m, '審稿桌：14 位學生的三項表決', () => SV.gotoStop(SV.stops.find((s) => s.id === 'board')));
    g.add(m);
    room.pick.push(m);
  }

  // ---------- 86 吋互動螢幕：學生談 AI 協作 ----------
  function buildDisplay() {
    // 現場的 86 吋螢幕裝在移動架上，這裡放在東北角、斜向教室中央
    const Y = 1.42, dg = new T.Group(), blk = new T.MeshStandardMaterial({ color: 0x101113, roughness: 0.35, metalness: 0.4 });
    dg.position.set(DIM.display.x, 0, DIM.display.z);
    dg.rotation.y = DIM.display.ry;
    const frame = new T.Mesh(new T.BoxGeometry(1.98, 1.15, 0.06), blk);
    frame.position.set(0, Y, 0);
    const base = new T.Mesh(new T.BoxGeometry(1.1, 0.07, 0.62), blk);
    base.position.set(0, 0.12, -0.05);
    dg.add(frame, base);
    [-0.32, 0.32].forEach((dx) => { const post = new T.Mesh(new T.BoxGeometry(0.06, 0.8, 0.06), blk); post.position.set(dx, 0.5, -0.06); dg.add(post); });
    const Wp = 1600, Hp = 900, c = SV.canvas(Wp, Hp), x = c.getContext('2d'), tex = SV.tex(c);
    const scr = new T.Mesh(new T.PlaneGeometry(1.9, 1.07), basic({ map: tex }));
    scr.position.set(0, Y, 0.032);
    dg.add(scr);
    SV.hot(dg, '互動螢幕：學生談 AI 協作', () => SV.gotoStop(SV.stops.find((s) => s.id === 'ai')));
    g.add(dg);
    room.pick.push(dg);
    let idx = 0, acc = 99;
    function draw() {
      const q = D.ai_literacy[idx], n = D.ai_literacy.length;
      const gr = x.createLinearGradient(0, 0, Wp, Hp);
      gr.addColorStop(0, '#191510'); gr.addColorStop(1, '#0d0b08');
      x.fillStyle = gr; x.fillRect(0, 0, Wp, Hp);
      const p = new SV.Panel(Wp, 'dark');
      p.pad = 110; p.y = 0;
      p.text(q.text, 70, { weight: 900, lh: 1.55 }).gap(26).text('—— ' + q.student, 40, { color: p.t.accent, weight: 700 });
      x.drawImage(p.c, 0, 0, Wp, p.y, 0, Math.max(190, (Hp - p.y) / 2 + 30), Wp, p.y);
      x.textBaseline = 'middle';
      x.fillStyle = '#E8C56B'; x.font = SV.font(40, 900);
      if ('letterSpacing' in x) x.letterSpacing = '8px';
      x.fillText('學生談 AI 協作', 110, 96);
      if ('letterSpacing' in x) x.letterSpacing = '0px';
      x.fillStyle = '#A89C88'; x.font = SV.font(32, 700); x.textAlign = 'right';
      x.fillText(`${idx + 1} / ${n}`, Wp - 110, 96);
      x.textAlign = 'left';
      x.fillStyle = 'rgba(232,197,107,0.5)'; x.fillRect(110, 140, Wp - 220, 3);
      x.fillStyle = '#8B7E68'; x.font = SV.font(27, 700);
      x.fillText(`出自 ${rocDate(D.meta.review_date)}審查會問卷，輕修錯字，不改原意`, 110, Hp - 60);
      tex.needsUpdate = true;
    }
    SV.onUpdate((dt) => {
      if (SV.current !== 'room') return;
      acc += dt;
      if (acc > 7.5) { acc = 0; draw(); idx = (idx + 1) % D.ai_literacy.length; }
    });
  }

  // ---------- 洞洞鋼板：出口牆 ----------
  function buildPegboard() {
    const grp = new T.Group();
    grp.position.set(hx - 0.012, DIM.exitY, DIM.exitZ); // 門邊的白牆
    grp.rotation.y = -PI / 2;
    const hp = new SV.Panel(1400, 'dark');
    hp.text('離開之前', 76, { weight: 900, lh: 1.25 }).text('學生留給下一位觀眾的一句話', 40, { color: hp.t.accent, weight: 900 });
    const head = SV.panelMesh(hp.finish({ tail: 0.5 }), 1.62);
    head.position.set(0, 0.98 - head.userData.h / 2, 0.004);
    grp.add(head);
    const top0 = 0.98 - head.userData.h - 0.05;
    const colX = [-0.55, 0, 0.55], colY = [top0, top0, top0], r = SV.rng(77);
    const accents = D.order.map((id) => D.events[id].color.light);
    D.exit_wall.forEach((q, i) => {
      const p = new SV.Panel(560, 'note', accents[i % 4]);
      p.gap(34).text(q.text, 54, { weight: 900, lh: 1.5 }).gap(8).text(q.student, 28, { color: p.t.mute, align: 'right' });
      const cv = p.finish({ radius: 8, tail: 0.6 });
      const cx = cv.getContext('2d');
      cx.fillStyle = '#2B2520'; cx.beginPath(); cx.arc(280, 40, 13, 0, PI * 2); cx.fill();
      cx.fillStyle = 'rgba(255,255,255,0.5)'; cx.beginPath(); cx.arc(276, 36, 4, 0, PI * 2); cx.fill();
      const m = SV.panelMesh(cv, 0.52);
      let k = 0;
      for (let j = 1; j < 3; j++) if (colY[j] > colY[k] + 0.001) k = j;
      const h = m.userData.h;
      m.position.set(colX[k] + (r() - 0.5) * 0.04, colY[k] - h / 2, 0.006 + i * 0.0006);
      m.rotation.z = (r() - 0.5) * 0.09;
      colY[k] -= h + 0.035;
      grp.add(m);
    });
    SV.hot(grp, '出口牆：學生留給下一位觀眾的話', () => SV.gotoStop(SV.stops.find((s) => s.id === 'exit')));
    g.add(grp);
    room.pick.push(grp);
  }

  function defineStops() {
    const stops = [
      { id: 'entry', label: '入口', world: 'room', view: room.spawn },
      { id: 'intro', label: '展覽說明', world: 'room', item: signItem, get view() { return SV.fitView(signItem); } },
      { id: 'valley', label: '縱谷與時間軸', world: 'room', view: { x: 4.05, z: MAP.z, yaw: PI / 2, pitch: -0.34 }, say: '點地圖上的光柱看事件簡介；點牆上的畫走進展間' },
      { id: 'board', label: '審稿桌', world: 'room', view: { x: 2.9, z: DIM.boardZ, yaw: -PI / 2, pitch: 0 } },
      { id: 'wall', label: '故事牆', world: 'room', view: { x: -2.2, z: MAP.z, yaw: PI / 2, pitch: 0.1 }, say: '點任何一幅畫，走進那個事件的展間' },
    ];
    D.order.slice().sort((a, b) => D.events[a].y0 - D.events[b].y0).forEach((id) => stops.push({ id, label: D.events[id].label, // 依年代先後
      world: id, color: D.events[id].color.dark }));
    stops.push({ id: 'ai', label: '學生談 AI', world: 'room', view: { x: 2.7, z: -2.7, yaw: SV.yawTo(2.7, -2.7, DIM.display.x, DIM.display.z), pitch: 0 } });
    stops.push({ id: 'refs', label: '參考資料', world: 'room', view: { x: 3.55, z: DIM.refsZ - 0.25, yaw: -PI / 2, pitch: 0.04 } });
    stops.push({ id: 'exit', label: '出口牆', world: 'room', view: { x: 3.45, z: DIM.exitZ, yaw: -PI / 2, pitch: 0.06 } });
    SV.stops = stops;
  }

  // ====================================================================
  //  事件展間（走進畫裡）
  // ====================================================================
  let audio = null;
  SV.guidePlaying = () => !!audio && !audio.paused;
  function stopAudio() {
    if (audio) { audio.pause(); audio.src = ''; audio = null; }
  }
  function toggleAudio(track, btn) {
    if (audio && audio._path === track.path) { if (audio.paused) audio.play(); else audio.pause(); return; }
    stopAudio();
    const a = audio = new Audio(track.path);
    audio._path = track.path;
    const set = (on) => { btn.material.map = on ? btn.userData.pause : btn.userData.play; btn.material.needsUpdate = true; if (btn.userData.onSwap) btn.userData.onSwap(); };
    audio.addEventListener('play', () => set(true));
    audio.addEventListener('pause', () => set(false));
    audio.addEventListener('ended', () => set(false));
    // 離開展間時 stopAudio() 會清空 src，瀏覽器也會丟 error；那不是載入失敗，不提示
    audio.addEventListener('error', () => { if (audio !== a) return; set(false); SV.say('音訊無法載入，請確認 outputs/media 資料夾有一併放上'); });
    audio.play().catch(() => SV.say('請再點一次播放'));
  }

  function sampleAt(img, fx, fy) {
    const c = SV.canvas(4, 4), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, Math.max(0, img.width * fx - 20), Math.max(0, img.height * fy - 20), 40, 40, 0, 0, 4, 4);
    const d = x.getImageData(1, 1, 1, 1).data;
    return new T.Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, T.SRGBColorSpace);
  }

  function sampleColor(img) {
    const c = SV.canvas(4, 4), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 4, 4, 40, 40, 0, 0, 4, 4);
    const d = x.getImageData(1, 1, 1, 1).data;
    return new T.Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, T.SRGBColorSpace);
  }

  // 展架的一頁：每一頁大小相同，字級取放得下的最大值；一欄太長就改成兩欄
  const SHEET = { W: 2000, H: 1400 };
  function fitSheet(make) {
    const probe = (cols, z) => { SV.sheet = { W: SHEET.W, H: SHEET.H, cols, z, probe: true }; try { return make().cv.over; } finally { SV.sheet = null; } };
    const best = (cols, max) => {
      let v = probe(cols, max), z = max, lo = 0, hi = max;
      if (v <= 1) return max;
      for (let i = 0; i < 5 && !(v <= 1 && v > 0.96); i++) { // 高度約與字級平方成正比，照比例逼近
        z *= Math.sqrt(0.985 / v);
        if (z >= hi || z <= lo) z = (lo + hi) / 2;
        v = probe(cols, z);
        if (v <= 1) lo = z; else hi = z;
      }
      return lo || 0.4;
    };
    let cols = 1, z = best(1, 1.75);
    if (z < 1.12) { const z2 = best(2, 1.5); if (z2 > z * 0.86) { cols = 2; z = z2; } }
    SV.sheet = { W: SHEET.W, H: SHEET.H, cols, z };
    try { return make(); } finally { SV.sheet = null; }
  }

  // 學生的心智圖：直式一頁，上面作者、中間原圖、下面說明；圖檔載入後才補畫
  const MAPSHEET = { W: 1800, H: 2520 }, MAPWIDE = { W: 2000, H: 1620 }; // 展間只有一張橫圖時用橫式
  const mapNote = (m) => '學生用 NotebookLM 依史料整理，圖中文字由 AI 生成，請對照史料。' + (m.terms.length ? m.terms.map((t) => `「${t}」`).join('') + '是當時官方的用語，不是本展的立場。' : '');
  function mapPage(m, acc, sheet, after) {
    const { W, H } = sheet, c = SV.canvas(W, H), x = c.getContext('2d');
    const draw = () => {
      x.fillStyle = '#FAF6ED'; x.fillRect(0, 0, W, H);
      x.fillStyle = acc; x.fillRect(0, 0, W, 16);
      x.textBaseline = 'middle'; x.textAlign = 'left';
      x.fillStyle = '#221C16'; x.font = SV.font(82, 900); x.fillText(m.student, 70, 110);
      x.font = SV.font(46, 700);
      const lines = SV.layout(x, mapNote(m), W - 140), y0 = H - 50 - lines.length * 68;
      x.fillStyle = 'rgba(43,37,32,0.22)'; x.fillRect(70, 186, W - 140, 3); x.fillRect(70, y0 - 28, W - 140, 3);
      x.fillStyle = '#4A4038';
      lines.forEach((l, i) => { let cx = 70; l.forEach((k) => { x.fillText(k.t, cx, y0 + 34 + i * 68); cx += x.measureText(k.t).width; }); });
      if (!m.pic || !m.pic.naturalWidth) return;
      const bh = y0 - 28 - 189 - 60, k = Math.min((W - 70) / m.w, bh / m.h);
      x.imageSmoothingQuality = 'high';
      x.drawImage(m.pic, (W - m.w * k) / 2, 219 + (bh - m.h * k) / 2, m.w * k, m.h * k);
    };
    draw();
    if (!m.pic) { m.pic = new Image(); m.pic.src = m.img; }
    if (!m.pic.complete) m.pic.addEventListener('load', () => { draw(); after(); }, { once: true });
    return c;
  }

  // only：只做第幾塊（省時間）；不給就全部做出來
  function chamberPanels(e) {
    const W = 1100, acc = e.color.light, out = [];
    const nm = dual(e.name_dual);
    const add = (g, label, tab, make) => out.push({ g, label, tab, make });
    // 給第一次接觸的人：三行大字，再來是這間會看到的名詞（data/plain_notes.json，老師審定）
    add(0, '三句話看懂這個事件', '三句話看懂', () => {
      const p = new SV.Panel(W, 'paper', acc);
      p.tag(`${e.years.replace('-', '–')}・${e.ethnic}`).gap(4).title('三句話看懂這個事件', 54).rule();
      e.plain.brief.forEach((b) => p.text(b.label, 30, { color: acc, weight: 900 }).text(b.text, 44, { weight: 900, lh: 1.45 }).text(`頁 ${b.page}`, 24, { color: p.t.mute }).gap(16));
      p.text('依原民會叢書整理的白話，不是原文；頁碼是原書頁碼。', 25, { color: p.t.mute });
      return { cv: p.finish() };
    });
    add(0, '這間會看到的名詞', '名詞解釋', () => {
      const p = new SV.Panel(W, 'paper', acc);
      p.tag('名詞解釋').gap(4).title('這間會看到的名詞', 54)
        .text('依原民會叢書整理的白話，括號內是原書頁碼；沒有頁碼的是一般用法。', 25, { color: p.t.mute }).rule();
      e.plain.terms.forEach((t) => p.cut().text(t.term, 34, { color: acc, weight: 900 }).text(t.text + (t.page ? `（${t.book ? t.book + '叢書，' : ''}頁 ${t.page}）` : ''), 30, { lh: 1.5 }).gap(14));
      return { cv: p.finish() };
    });
    add(0, '名字的來歷', '名字的來歷', () => {
    const p = new SV.Panel(W, 'paper', acc);
    p.tag(`${e.years.replace('-', '–')}・${e.ethnic}`).gap(4).title(nm[0], 74);
    if (nm[1]) p.text(nm[1], 46, { color: acc, weight: 900 });
    p.text(e.place, 29, { color: p.t.mute }).rule()
      .label('名字的來歷').text(e.name_note, 34)
      .gap(16).label('學生怎麼讀這個事件').text(e.brief, 32, { color: p.t.sub })
      .gap(14).chips(e.focus);
    return { cv: p.finish() };
    });

    // 原民會叢書怎麼記：依原民會叢書整理的摘要（data/core_sources.json），每條附原書頁碼；全文連到官方網站
    if (e.core) {
      const secs = ['時間與地點', '起因', '經過', '結果與影響', '記載與記憶'];
      const mk = (title, names, last) => {
        add(0, '原民會叢書怎麼記：' + title, title.split('，')[0], () => {
        const q = new SV.Panel(W, 'paper', acc), marks = [];
        q.tag('原民會叢書怎麼記').gap(4).title(title, 54)
          .text('以下是本展依原書整理的摘要，不是原文；括號內是原書頁碼。加引號的詞是當時官方的用語。', 25, { color: q.t.mute }).rule();
        names.forEach((n) => {
          const its = e.core.items.filter((i) => i.section === n);
          if (!its.length) return;
          q.label(n);
          its.forEach((i) => q.text(`${i.text}（${i.src === 'naer' ? '國教院教材 ' : ''}頁 ${i.page}）`, 30, { lh: 1.5, bar: 'rgba(43,37,32,0.22)', indent: 26 }).gap(10));
          if (n === '時間與地點') (e.core.extra || []).forEach((x) => q.text(`${x.text}（頁 ${x.page}）`, 30, { lh: 1.5, bar: 'rgba(43,37,32,0.22)', indent: 26 }).gap(10));
          q.gap(6);
        });
        if (last) {
          q.rule().label('出處').text(`${e.core.title}，${e.core.author}著，原住民族委員會出版（${e.core.year}）。`, 25, { color: q.t.sub }).gap(8);
          marks.push({ y: q.y, kind: 'link', item: { title: '原民會電子書城', path: e.core.alilin, label: '讀全文：原民會電子書城　↗' } });
          q.gap(125);
          marks.push({ y: q.y, kind: 'link', item: { title: '國教院補充教材', path: e.core.naer, label: '國教院補充教材（PDF）　↗' } });
          q.gap(125);
        }
        return { cv: q.finish(), marks, u: q.u, pad: q.pad };
        });
      };
      mk('事件怎麼發生', secs.slice(0, 3), false);
      mk('後來，以及兩種記法', secs.slice(3), true);
      // 族人口述：只放叢書裡印出來的原句，附口述者與頁碼；書中沒有原句的事件就不設這一頁
      if (e.core.oral.length) add(0, '族人怎麼說', '族人怎麼說', () => {
        const q = new SV.Panel(W, 'paper', acc);
        q.tag('族人口述・引自原民會叢書').gap(4).title('族人怎麼說', 54)
          .text('以下照錄書中的口述原句，括號內是原書頁碼。每個人記得的不一定相同，也可能和文獻記載不同。', 25, { color: q.t.mute }).rule();
        e.core.oral.forEach((o) => q.text(`「${o.text.replace(/’/g, "'")}」`, 34, { weight: 900, lh: 1.5, bar: acc, indent: 30 })
          .text(`—— ${o.speaker}（${o.note}，頁 ${o.page}）`, 25, { color: q.t.sub, indent: 30 }).gap(14));
        return { cv: q.finish() };
      });
    }

    if (e.draft) add(1, 'AI 初稿（未經審查）', 'AI 初稿', () => {
      const p = new SV.Panel(W, 'paper', AI_RED);
      p.tag('第一幕・AI 初稿（未經審查）').gap(4).title(e.draft.title, 58)
        .text('以下文句由 AI 生成，僅供審查，不得視為史實。它讀起來很順，可是它不是族人，它會說錯話。', 29, { color: AI_RED, weight: 900 })
        .rule();
      e.draft.quotes.forEach((q) => p.text('「' + q + '」', 36, { hi: true, bar: 'rgba(43,37,32,0.35)', indent: 34, lh: 1.7 }).gap(22));
      p.label('審稿提醒').text(e.draft.note, 30, { color: p.t.sub })
        .gap(14).text('標色字是清代或日治官方的用語，照錄原文供審查，不是本展的立場。', 25, { color: p.t.mute });
      return { cv: p.finish() };
    });

    if (e.rewrites.length) add(2, '紅筆對照', '紅筆對照', () => {
      const p = new SV.Panel(W, 'paper', acc);
      p.tag('第二幕・紅筆對照').gap(4).title('學生把 AI 的句子改回來', 54).rule();
      e.rewrites.forEach((r, i) => {
        p.label('AI 寫的（AI 生成）').text(r.ai, 30, { color: p.t.mute, strike: true, strikeColor: 'rgba(179,38,30,0.75)', hi: false })
          .gap(8).label('學生改寫').text(r.rewrite, 38, { weight: 900, lh: 1.5 })
          .gap(6).text('為什麼改：' + r.reason, 28, { color: p.t.sub })
          .text('—— ' + r.student, 26, { color: acc, align: 'right' });
        if (i < e.rewrites.length - 1) p.rule();
      });
      return { cv: p.finish() };
    });

    for (let i = 0; i < e.three.length; i += 2) add(2, '學生的三句', '學生的三句', () => {
      const p = new SV.Panel(W, 'paper', acc);
      p.tag('第三幕・學生的三句').gap(4).title('事實 → 差異 → 省思', 54).rule();
      e.three.slice(i, i + 2).forEach((s, j, arr) => {
        p.text(s.student, 28, { color: acc, weight: 900 })
          .label('事實句').text(s.fact, 33)
          .label('差異句').text(s.difference, 33)
          .label('省思句').text(s.reflection, 35, { weight: 900 });
        if (j < arr.length - 1) p.rule();
      });
      return { cv: p.finish() };
    });

    add(2, '佳句與學生成果', '佳句與成果', () => {
    const p = new SV.Panel(W, 'paper', acc);
    p.tag('佳句與成果').gap(8);
    e.laurel.forEach((q) => p.text('「' + q.text + '」', 39, { weight: 900, bar: acc, indent: 34, lh: 1.55 }).text('—— ' + q.student, 26, { color: acc, align: 'right' }).gap(16));
    p.rule().label('這個事件的學生成果');
    e.outputs.forEach((o) => p.text(`${o.student}　${o.output}`, 29, { lh: 1.5 }));
    p.gap(12).label(`NotebookLM 筆記本 ${e.notebooks.length} 本`).text(e.notebooks.join('、'), 26, { color: p.t.mute });
    return { cv: p.finish() };
    });

    if (e.audio.length) add(1, 'AI 口述導覽', '口述導覽', () => {
      const p = new SV.Panel(W, 'paper', acc);
      const marks = [];
      p.tag('聆聽').gap(4).title('AI 口述導覽', 54)
        .text('NotebookLM 依史料生成的語音，內容為 AI 生成，請對照史料聆聽。', 27, { color: AI_RED, weight: 900 }).rule();
      e.audio.forEach((a) => {
        p.cut().text(a.title, 36, { weight: 900 }).text(a.note, 27, { color: p.t.sub });
        marks.push({ y: p.y, kind: 'audio', item: a });
        p.gap(150);
      });
      if (e.video.length) {
        p.rule().label('影片（一般瀏覽模式會另開分頁）');
        e.video.forEach((v) => { p.text(v.title, 31, { weight: 900 }); marks.push({ y: p.y, kind: 'video', item: v }); p.gap(130); });
      }
      return { cv: p.finish(), marks, u: p.u, pad: p.pad };
    });
    // 出口門兩側：學生的心智圖，先左後右
    const half = Math.ceil(e.maps.length / 2);
    e.maps.forEach((m, i) => {
      const who = m.student.split('・').pop();
      add(i < half ? 3 : 4, `${m.student} 的心智圖`, who, () => {
        const p = new SV.Panel(W, 'paper', acc);
        p.tag('學生的心智圖').gap(4).title(m.student, 54).text(mapNote(m) + (SV.panelZoom > 1 && m.h > m.w * 1.2 ? '圖很大，可以上下左右滑動看。' : ''), 28, { color: p.t.sub });
        return { cv: p.finish() };
      });
      out[out.length - 1].map = m;
    });
    return out.sort((x, y) => x.g - y.g);
  }

  SV.makeWorld = function (id) {
    const e = D.events[id];
    const grp = new T.Group();
    SV.scene.add(grp);
    const pano = SV.imgs[e.panorama];
    const colored = /gorge/.test(e.panorama); // 太魯閣是彩色山景（教室西牆那幅），其餘三間是水墨
    const paper = pano ? (colored ? sampleAt(pano, 0.44, 0.04) : sampleColor(pano)) : new T.Color(0xf1e9d9);
    const world = {
      group: grp,
      pick: [],
      bg: paper,
      title: e.name_dual,
      spawn: { x: 0, z: 1.5, yaw: 0, pitch: 0.1 },
      clamp(p) { const r = Math.hypot(p.x, p.z); if (r > 5.7) { p.x *= 5.7 / r; p.z *= 5.7 / r; } return true; },
      onLeave() { stopAudio(); SV.mirrorDrop(water); SV.scene.remove(grp); SV.disposeTree(grp); delete SV.worlds[id]; },
    };
    SV.worlds[id] = world;

    grp.add(SV.skyDome(id, paper));
    // 環景：水墨橫幅鏡射成一圈
    const R = 19;
    let cyl = null;
    if (pano) {
      const tx = SV.tex(pano);
      tx.wrapS = T.MirroredRepeatWrapping;
      tx.repeat.x = 2;
      const hgt = (PI * R) / (pano.width / pano.height);
      cyl = new T.Mesh(new T.CylinderGeometry(R, R, hgt, 72, 1, true), SV.skyPano(id, tx, paper, colored));
      cyl.position.y = hgt / 2 - hgt * (colored ? 0.33 : 0.085);
      cyl.rotation.y = PI * (colored ? 0.5 : 0.25);
      grp.add(cyl);
    }
    const fc = SV.canvas(512, 512), fx = fc.getContext('2d');
    const groundCol = colored ? sampleAt(pano, 0.62, 0.9).lerp(new T.Color(0xf1ead8), 0.45) : paper;
    fx.fillStyle = '#' + groundCol.getHexString(T.SRGBColorSpace); fx.fillRect(0, 0, 512, 512);
    const fg = fx.createRadialGradient(256, 256, 60, 256, 256, 256);
    fg.addColorStop(0, 'rgba(90,78,62,0)'); fg.addColorStop(0.6, 'rgba(90,78,62,0.06)'); fg.addColorStop(1, 'rgba(90,78,62,0.3)');
    fx.fillStyle = fg; fx.fillRect(0, 0, 512, 512);
    if (colored) { // 彩色山景：腳下是一塊圓形平台，邊緣淡出，往外看得到溪谷
      const am = fx.createRadialGradient(256, 256, 120, 256, 256, 250);
      am.addColorStop(0, 'rgba(0,0,0,1)'); am.addColorStop(1, 'rgba(0,0,0,0)');
      fx.globalCompositeOperation = 'destination-in';
      fx.fillStyle = am; fx.fillRect(0, 0, 512, 512);
      fx.globalCompositeOperation = 'source-over';
      const deep = new T.Mesh(new T.CircleGeometry(R, 48), basic({ color: sampleAt(pano, 0.5, 0.82) }));
      deep.rotation.x = -PI / 2;
      deep.position.y = cyl ? cyl.position.y - cyl.geometry.parameters.height / 2 + 0.05 : -8;
      grp.add(deep);
    }
    const style = { cepo: 'sea', dafen: 'cloud', cikasuan: 'field' }[id];
    const floor = new T.Mesh(new T.CircleGeometry(colored ? 8.2 : R, 72), colored ? basic({ map: SV.tex(fc), transparent: true }) : SV.inkGround(R, paper, new T.Color(0x3a3229), style));
    floor.rotation.x = -PI / 2;
    floor.userData.floor = true;
    grp.add(floor);
    world.pick.push(floor);
    const ringM = new T.Mesh(new T.RingGeometry(5.86, 5.9, 120), basic({ color: new T.Color(e.color.light), transparent: true, opacity: 0.55 }));
    ringM.rotation.x = -PI / 2;
    ringM.position.y = 0.01;
    grp.add(ringM);

    const water = SV.chamberScape(id, grp, paper, colored);

    // 正前方：這個事件的水墨地景
    const PZ = -6.0, PS = 2.3, PY = 3.06; // 畫掛在展架上方，不被擋住
    const frame = new T.Mesh(new T.BoxGeometry(PS + 0.12, PS + 0.12, 0.06), basic({ color: 0x1c1814 }));
    frame.position.set(0, PY + PS / 2, PZ - 0.035);
    const pic = new T.Mesh(new T.PlaneGeometry(PS, PS), SV.livePic(SV.imgs[e.image], 0.6));
    pic.position.set(0, PY + PS / 2, PZ);
    grp.add(frame, pic);
    const tc = SV.canvas(2000, 420), tx2 = tc.getContext('2d'), nm = dual(e.name_dual);
    tx2.textAlign = 'center'; tx2.textBaseline = 'middle';
    if (colored) { SV.roundRect(tx2, 330, 8, 1340, 400, 44); tx2.fillStyle = 'rgba(250,246,237,0.9)'; tx2.fill(); }
    tx2.fillStyle = '#221C16'; tx2.font = SV.font(nm[1] ? 150 : 104, 900);
    tx2.fillText(nm[0], 1000, 120, 1900);
    tx2.fillStyle = e.color.light; tx2.font = SV.font(76, 900);
    tx2.fillText(nm[1] ? nm[1] : e.years.replace('-', '–'), 1000, 290, 1900);
    const title = SV.panelMesh(tc, 2.9);
    title.position.set(0, PY + PS + 0.38, PZ);
    grp.add(title);
    const np = new SV.Panel(900, 'paper', e.color.light);
    np.text(`${e.years.replace('-', '–')}｜${e.place}`, 36, { weight: 900, align: 'center' }).text(colored ? '水墨地景與四周山景皆為 AI 生成圖像，非歷史影像' : 'AI 生成水墨地景，非歷史影像', 27, { color: np.t.mute, align: 'center' });
    const note = SV.panelMesh(np.finish({ topBar: false, tail: 0.5 }), 2.2);
    note.position.set(PS / 2 + 1.25, PY + note.userData.h / 2, PZ);
    grp.add(note);

    // 三座一樣大的展架，由左到右就是閱讀順序；每座一次只攤開一頁，其餘收在上方頁籤
    // 出口門兩側再各一座直式展架，放學生的心智圖
    const Y0 = 0.5, TAB = 0.2, HEAD = 0.34, risers = [];
    const route = chamberPanels(e), stands = [];
    route.forEach((it, i) => {
      it.no = i + 1;
      it.route = route;
      it.redo = it.make; // 放大閱讀時重新排成直式一欄
      it.btns = [];
    });
    world.route = route;
    const wood = basic({ color: 0x17130f });
    ['認識這個事件', 'AI 怎麼寫', '學生怎麼說', '學生的心智圖', '學生的心智圖'].forEach((name, g) => {
      const pages = route.filter((it) => it.g === g);
      if (!pages.length) return;
      const rear = g > 2, wide = rear && e.maps.length === 1 && pages[0].map.w > pages[0].map.h, SH = wide ? MAPWIDE : rear ? MAPSHEET : SHEET, BW = wide ? 2 : rear ? 1.5 : 2.3, BH = (BW * SH.H) / SH.W, RAD = rear ? 5.3 : 4.1;
      const th = ((rear ? (g === 3 ? (wide ? 156 : 159) : 201) : (g - 1) * 35.5) * PI) / 180, top = Y0 + BH + TAB + HEAD, cy = Y0 + BH / 2;
      const pg = new T.Group();
      pg.position.set(RAD * Math.sin(th), 0, -RAD * Math.cos(th));
      pg.rotation.y = -th;
      const board = new T.Mesh(new T.BoxGeometry(BW + 0.1, top - Y0 + 0.08, 0.04), wood);
      board.position.set(0, (top + Y0) / 2, -0.03);
      pg.add(board);
      [-0.35 * BW, 0.35 * BW].forEach((dx) => {
        const leg = new T.Mesh(new T.BoxGeometry(0.06, Y0, 0.04), wood), foot = new T.Mesh(new T.BoxGeometry(0.07, 0.03, 0.5), wood);
        leg.position.set(dx, Y0 / 2, -0.03);
        foot.position.set(dx, 0.015, -0.03);
        pg.add(leg, foot);
      });
      const sh = new T.Mesh(new T.PlaneGeometry(BW * 1.2, 1.1), basic({ map: SV.radialTex('rgba(60,50,40,0.36)', 'rgba(60,50,40,0)'), transparent: true, depthWrite: false }));
      sh.rotation.x = -PI / 2;
      sh.position.y = 0.012;
      pg.add(sh);
      // 展架標題
      const hc = SV.canvas(1600, (1600 * HEAD) / BW), hx2 = hc.getContext('2d'), hm = hc.height / 2;
      hx2.textBaseline = 'middle';
      hx2.fillStyle = e.color.light;
      hx2.beginPath(); hx2.arc(hm + 6, hm, hm * 0.62, 0, PI * 2); hx2.fill();
      hx2.fillStyle = '#FFFFFF'; hx2.textAlign = 'center'; hx2.font = SV.font(hm * 0.86, 900);
      hx2.fillText('一二三四五'[g], hm + 6, hm + 3);
      hx2.fillStyle = '#FAF6ED'; hx2.textAlign = 'left'; hx2.font = SV.font(hm * 0.98, 900);
      hx2.fillText(name, hm * 2 + 22, hm + 3);
      const head = SV.panelMesh(hc, BW);
      head.position.set(0, Y0 + BH + TAB + HEAD / 2, 0);
      pg.add(head);

      const stand = { cur: null, show: null };
      const hop = g === 2 && route.find((it) => it.map); // 第三座多一個頁籤，直接走到出口門旁的心智圖
      const n = pages.length + (hop ? 1 : 0), tw = BW / Math.max(rear ? 2 : 3, n);
      const label = (txt, on) => {
          const c = SV.canvas(Math.round(tw * 700), Math.round(TAB * 700)), x = c.getContext('2d');
          x.fillStyle = on ? '#FAF6ED' : '#3A332B';
          SV.roundRect(x, 4, 8, c.width - 8, c.height + 20, 16); x.fill();
          if (on) { x.fillStyle = e.color.light; x.fillRect(4, c.height - 8, c.width - 8, 8); }
          x.textAlign = 'center'; x.textBaseline = 'middle';
          x.fillStyle = on ? '#221C16' : '#E4DAC6';
          let px = 52;
          do { x.font = SV.font(px, 900); px -= 2; } while (x.measureText(txt).width > c.width - 40);
          x.fillText(txt, c.width / 2, c.height / 2 + 6);
          return SV.tex(c);
      };
      if (hop) {
        const hm3 = new T.Mesh(new T.PlaneGeometry(tw, TAB), basic({ map: label('看心智圖　→', false), transparent: true }));
        hm3.position.set(-BW / 2 + tw * (n - 0.5), Y0 + BH + TAB / 2, 0.002);
        SV.hot(hm3, '到出口門旁看學生的心智圖', () => SV.focusPanel(hop));
        pg.add(hm3);
      }
      pages.forEach((it, i) => {
        // 頁籤：亮的是攤開的那一頁
        const tab = (on) => {
          const same = pages.filter((q) => q.tab === it.tab);
          return label(`${it.no}　${it.tab}${same.length > 1 ? ' ' + (same.indexOf(it) + 1) : ''}`, on);
        };
        const tOn = tab(true), tOff = tab(false);
        const tm = new T.Mesh(new T.PlaneGeometry(tw, TAB), basic({ map: tOff, transparent: true }));
        tm.position.set(-BW / 2 + tw * (i + 0.5), Y0 + BH + TAB / 2, 0.002);
        SV.hot(tm, `${it.no}　${it.label}`, () => (SV.mode === 'screen' ? SV.focusPanel(it) : it.show()));
        pg.add(tm);
        it.tab3d = { mesh: tm, on: tOn, off: tOff };
        Object.assign(it, { head, pg, pcy: cy, bw: BW, bh: BH, sheet: SH, w: BW, h: BH + TAB, cy: cy + TAB / 2, x: pg.position.x, z: pg.position.z, ry: -th });
        it.show = () => {
          if (stand.cur === it) return;
          if (stand.cur) { stand.cur.page.visible = false; stand.cur.tab3d.mesh.material.map = stand.cur.tab3d.off; }
          const first = !stand.cur;
          stand.cur = it;
          if (!it.page) buildPage(it, pg, cy);
          it.page.visible = true;
          tm.material.map = tOn;
          if (!first) SV.tween(0.32, (k) => { it.page.position.x = 0.1 * (1 - k); it.page.children[0].material.opacity = 0.25 + 0.75 * k; });
        };
      });
      pg.userData.bw = BW;
      grp.add(pg);
      world.pick.push(pg);
      risers.push(pg);
      stands.push(pg);
      pages[0].show();
    });
    // 抵達後趁空檔把其餘各頁先備好，翻頁才不會頓一下
    const prepare = () => {
      const it = SV.worlds[id] === world && route.find((r) => !r.page);
      if (!it) return;
      buildPage(it, it.pg, it.pcy);
      it.page.visible = false;
      setTimeout(prepare, 260);
    };
    function buildPage(it, pg, cy) {
      const BW = it.bw, BH = it.bh;
      let m = null;
      const s = it.map ? { cv: mapPage(it.map, e.color.light, it.sheet, () => { if (m) m.material.map.needsUpdate = true; }) } : fitSheet(it.make), k = BW / s.cv.width;
      const page = (it.page = new T.Group());
      it.cv = s.cv;
      page.position.set(0, cy, 0.004);
      m = SV.panelMesh(s.cv, BW);
      SV.hot(m, `${it.no}　靠近看：${it.label}`, () => SV.focusPanel(it));
      m.userData.hot.grow = m;
      page.add(m);
      (s.marks || []).forEach((mk) => {
        const isA = mk.kind === 'audio', isL = mk.kind === 'link', bw = (isL ? 467 : 344) * s.u * k, at = s.cv.at(mk.y);
        const play = SV.tex(pill(isA ? '▶　播放導聆' : mk.item.label || '另開分頁看影片　↗', isA ? e.color.light : '#3A3530', null, isL ? 50 : 56));
        const b = new T.Mesh(new T.PlaneGeometry(bw, bw * 0.208), basic({ map: play, transparent: true }));
        b.userData.play = play;
        if (isA) b.userData.pause = SV.tex(pill('❚❚　暫停', '#2B2520'));
        b.position.set(-BW / 2 + at.x * k + bw / 2, BH / 2 - (at.y + (isA ? 70 : 60) * s.u) * k, 0.008);
        SV.hot(b, isA ? `播放：${mk.item.title}` : isL ? `另開分頁：${mk.item.title}` : `影片：${mk.item.title}`, () => {
          if (isA) toggleAudio(mk.item, b);
          else if (SV.mode === 'screen') window.open(mk.item.path, '_blank', 'noopener');
          else SV.say(isL ? '連結請在一般瀏覽模式開啟' : '影片請在一般瀏覽模式開啟');
        });
        b.renderOrder = 2; // 一定畫在頁面之後，圓角才不會透出後面的深色背板
        page.add(b);
        it.btns.push({ mesh: b });
      });
      pg.add(page);
    }
    // 走動時不穿過展架
    const round = world.clamp;
    world.clamp = (p, from) => {
      const hit = (v) => stands.some((g) => {
        const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y), dx = v.x - g.position.x, dz = v.z - g.position.z;
        return Math.abs(dx * c - dz * s) < g.userData.bw / 2 + 0.2 && Math.abs(dx * s + dz * c) < 0.45;
      });
      round(p);
      return !(hit(p) && !(from && hit(from)));
    };

    // 回教室的門
    const gate = new T.Group();
    gate.position.set(0, 0, 5.35);
    gate.rotation.y = PI;
    const dark = basic({ color: 0x1c1814 });
    [-0.82, 0.82].forEach((dx) => { const post = new T.Mesh(new T.BoxGeometry(0.08, 2.4, 0.08), dark); post.position.set(dx, 1.2, 0); gate.add(post); });
    const lintel = new T.Mesh(new T.BoxGeometry(1.8, 0.08, 0.08), dark);
    lintel.position.set(0, 2.44, 0);
    gate.add(lintel);
    const gp = new SV.Panel(900, 'dark');
    gp.text('←　回到 403 教室', 64, { weight: 900, align: 'center' }).text('回到故事牆前，繼續看下一幅畫', 30, { color: gp.t.mute, align: 'center' });
    const gm = SV.panelMesh(gp.finish(), 1.45);
    gm.position.set(0, 1.5, 0);
    gate.add(gm);
    const pz = DIM.paintZ[D.order.indexOf(id)];
    SV.hot(gate, '回到 403 教室', () => SV.enterWorld('room', { x: -2.2, z: MAP.z, yaw: PI / 2, pitch: 0.1 }));
    grp.add(gate);
    world.pick.push(gate);

    // 進場動態：環景緩緩轉定、鏡頭往前滑、面板一片片從地面升起，空中有懸浮微粒
    SV.motes(grp, 170, { x: 0, y: 2.3, z: 0, sx: 7, sy: 2.3, sz: 7 }, colored ? 0xffffff : 0x3a3028, colored ? 0.05 : 0.03, colored);
    const baseRot = cyl ? cyl.rotation.y : 0;
    world.onEnter = () => {
      SV.sfx('arrive');
      setTimeout(prepare, 2600);
      risers.forEach((pg, i) => {
        const y0 = pg.position.y;
        pg.position.y = y0 - 2.4;
        pg.visible = false;
        SV.tween(0.45 + i * 0.12, () => {}, () => { pg.visible = true; SV.tween(0.85, (k) => { pg.position.y = y0 - 2.4 * (1 - k); }); });
      });
      if (cyl) SV.tween(2.8, (k) => { cyl.rotation.y = baseRot + 0.45 * (1 - k); });
      if (SV.mode === 'screen') {
        const z0 = world.spawn.z;
        SV.rig.position.z = z0 + 2.4;
        SV.tween(1.8, (k) => { SV.rig.position.z = z0 + 2.4 * (1 - k); });
      }
    };
    return world;
  };

  // ====================================================================
  //  AR：把縱谷地圖放進眼前的真實空間
  // ====================================================================
  let arRoot = null, saved = null;
  SV.ar = {
    pick: [],
    begin() {
      closeCard();
      const root = SV.mapRoot;
      saved = { parent: root.parent, pos: root.position.clone() };
      arRoot = new T.Group();
      SV.scene.add(arRoot);
      arRoot.add(root);
      root.position.set(0, 0, 0);
      arRoot.scale.setScalar(0.3);
      arRoot.position.set(0, SV.st.xrFloor ? 0.78 : -0.72, -1.05);
      SV.setGlow(1);
    },
    end() {
      closeCard();
      if (!saved) return;
      saved.parent.add(SV.mapRoot);
      SV.mapRoot.position.copy(saved.pos);
      SV.scene.remove(arRoot);
      arRoot = saved = null;
    },
  };
})();
