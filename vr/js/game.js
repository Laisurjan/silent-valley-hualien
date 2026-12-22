/* 縱谷無言・虛實展間 — 公文桌：教學遊戲「總督的算盤」的立體版
 * 牌庫、結局、開場文字由 scripts/generate_vr.py 直接擷取自 outputs/governor_game.html（正本），
 * 這裡只有規則引擎（照原版移植）與桌上的翻牌呈現。要改牌面請改 governor_game.html 再重跑產生器。
 * 設計原則沿用原版：玩家扮演殖民官僚，牌面用語為日方視角並於開場註明；族人零直接引語是刻意設計。
 */
(function () {
  'use strict';
  const SV = window.SV, T = window.THREE, PI = Math.PI;
  const basic = (o) => new T.MeshBasicMaterial(Object.assign({ toneMapped: false, fog: false }, o));
  let G, root, S = null, byId = {}, pickList = [];
  let cardG, front, frontTex, frontCv, hud, hudCv, hudTex, btnL, btnR, btnOne, ledger = null, busy = false, phase = 'idle';
  const CW = 900, CH = 1240, CARD_W = 0.7, CARD_H = (CARD_W * CH) / CW;
  const STACK = new T.Vector3(-0.36, 0.83, 0.02), SHOW = new T.Vector3(0, 1.5, 0.15);
  const qStack = new T.Quaternion().setFromEuler(new T.Euler(-PI / 2, PI, 0.12, 'XYZ'));
  const qShow = new T.Quaternion().setFromEuler(new T.Euler(-0.07, 0, 0, 'XYZ'));
  const METERS = [['t', '東京'], ['b', '預算'], ['a', '軍警'], ['c', '平穩']];

  // ---------- 規則引擎（移植自 governor_game.html） ----------
  const newState = () => ({
    year: 1896, t: 60, b: 62, a: 50, c: 40,
    con: 0, tru: 0, rhe: 0, sil: 0, hat: 0,
    erase: [], cnt: { massacre: 0, confiscate: 0, relocate: 0, lure: 0 },
    uses: {}, done: {}, flags: {}, queue: [], sched: [], cur: null, over: false,
  });
  function cn(n) {
    const d = '〇一二三四五六七八九';
    if (n < 10) return n === 1 ? '元' : d[n];
    if (n < 20) return '十' + (n % 10 ? d[n % 10] : '');
    return d[Math.floor(n / 10)] + '十' + (n % 10 ? d[n % 10] : '');
  }
  function eraName(y) {
    if (y < 1912) return '明治' + cn(y - 1867) + '年';
    if (y < 1926) return '大正' + cn(y - 1911) + '年';
    return '昭和' + cn(y - 1925) + '年';
  }
  const clamp = (v) => Math.max(0, Math.min(100, v));
  function condOK(c) {
    if (c.need && !S.flags[c.need]) return false;
    if (c.needCon && S.con < c.needCon) return false;
    return true;
  }
  function pickCard() {
    if (S.queue.length) return byId[S.queue.shift()];
    for (const id of ['38', '37']) { const c = byId[id]; if (c && condOK(c) && !(S.uses[id] >= c.max)) return c; }
    const fx = G.deck.filter((c) => c.kind === 'fixed' && !S.done[c.id] && c.year <= S.year && condOK(c)).sort((x, y) => x.year - y.year || x.ord - y.ord);
    if (fx.length) return fx[0];
    const pool = G.deck.filter((c) => c.kind === 'random' && condOK(c) && S.year >= c.minY && S.year <= c.maxY && (S.uses[c.id] || 0) < c.max);
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
    return { id: 'pad', kind: 'random', title: '例行公文', max: 99, text: '今天桌上沒有需要你決定的事。\n山很安靜。安靜得像一份已經歸檔的卷宗。', L: { lab: '批閱' }, R: { lab: '批閱' } };
  }
  function checkDeath() {
    if (S.t <= 0) return 'tokyo';
    if (S.b <= 0) return 'broke';
    if (S.a <= 0) return 'mutiny';
    if (S.a >= 100) return 'puppet';
    if (S.c <= 0) return 'uprising';
    if (S.c >= 100) return 'complete';
    return null;
  }
  let pendingEnd = null;
  function advance(dy) {
    for (let i = 0; i < dy; i++) {
      S.year++;
      S.b = clamp(S.b - 1);
      S.c = clamp(S.c - (1 + (S.hat >= 3 ? 1 : 0) + (S.hat >= 6 ? 1 : 0)));
      S.sched.forEach((s) => s.left--);
      const due = S.sched.filter((s) => s.left <= 0);
      S.sched = S.sched.filter((s) => s.left > 0);
      due.forEach((s) => S.queue.push(s.id));
      if (S.year >= 1936) { pendingEnd = 'endless'; return; }
      const dead = checkDeath();
      if (dead) { pendingEnd = dead; return; }
    }
  }
  // 回傳 {end:key} 或 {res:text} 或 {}
  function applyChoice(side) {
    const c = S.cur, opt = c.one ? c.O : c[side];
    S.uses[c.id] = (S.uses[c.id] || 0) + 1;
    if (c.kind === 'fixed') S.done[c.id] = true;
    if (opt.fx) for (const k in opt.fx) S[k] = clamp(S[k] + opt.fx[k]);
    if (opt.hid) for (const k in opt.hid) S[k] += opt.hid[k];
    if (opt.era) S.erase.push(opt.era);
    if (opt.cnt) S.cnt[opt.cnt]++;
    if (opt.flag) S.flags[opt.flag] = true;
    if (c.id === '30' && S.rhe >= 5) S.t = clamp(S.t - 30); // 霧社清算
    if (opt.resign) return { end: 'resign' };
    if (opt.sched) S.sched.push({ id: opt.sched.id, left: opt.sched.delay });
    if (opt.next) S.queue.push(opt.next);
    if (opt.loop) { S.done[c.id] = false; S.queue.push(c.id); }
    const dt = opt.dt !== undefined ? opt.dt : c.dt !== undefined ? c.dt : 1;
    pendingEnd = null;
    advance(dt);
    if (pendingEnd) return { end: pendingEnd };
    if (c.final) return { end: 'complete' };
    const dead = checkDeath();
    if (dead) return { end: dead };
    return opt.res ? { res: opt.res } : {};
  }

  // ---------- 音效（移植）----------
  let actx = null, bgm = null, musicOn = true;
  function ctx() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  const V = () => (SV.vol ? SV.vol.sfx : 1);
  function noise(t, dur, vol, freq, type) {
    vol *= V();
    const c = ctx(), len = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = f.type === 'bandpass' ? 1.8 : 0.7;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t); src.stop(t + dur + 0.02);
  }
  function tone(t, freq, dur, vol, type) {
    vol *= V();
    const c = ctx(), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.03);
  }
  function sfx(kind) {
    try {
      const t = ctx().currentTime;
      if (kind === 'stamp') { noise(t, 0.035, 0.16, 700, 'lowpass'); tone(t, 92, 0.16, 0.12, 'triangle'); tone(t + 0.012, 58, 0.11, 0.08); noise(t + 0.12, 0.1, 0.045, 1500); }
      else { noise(t, 0.09, 0.11, 1800); noise(t + 0.055, 0.12, 0.08, 3200); noise(t + 0.14, 0.08, 0.045, 900, 'highpass'); }
    } catch (e) { /* 沒有音訊裝置時靜音即可 */ }
  }
  SV.bgmPlaying = () => !!bgm && !bgm.paused;
  function music(on) {
    if (on && musicOn) {
      if (!bgm) { bgm = new Audio('../outputs/Sealed%20Register.mp3'); bgm.loop = true; SV.volHooks.push(() => { bgm.volume = 0.35 * SV.vol.music; }); }
      bgm.volume = 0.35 * SV.vol.music;
      bgm.play().catch(() => {});
    } else if (bgm) bgm.pause();
  }

  // ---------- 畫面 ----------
  function pillBtn(tag, label, bg, fg) {
    const c = SV.canvas(760, 200), x = c.getContext('2d');
    SV.roundRect(x, 4, 4, 752, 192, 30);
    x.fillStyle = bg; x.fill();
    x.lineWidth = 4; x.strokeStyle = 'rgba(232,197,107,0.75)'; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    if (tag) {
      x.fillStyle = '#E8C56B'; x.font = SV.font(30, 900);
      x.fillText(tag, 380, 46);
    }
    x.fillStyle = fg || '#F5F1EA';
    let px = tag ? 50 : 64;
    x.font = SV.font(px, 900);
    const lines = SV.layout(x, label, 700, false).map((l) => l.map((k) => k.t).join(''));
    if (lines.length > 2) { px = 40; x.font = SV.font(px, 900); }
    const ls = SV.layout(x, label, 700, false).map((l) => l.map((k) => k.t).join('')).slice(0, 3);
    const lh = px * 1.3, y0 = (tag ? 122 : 104) - ((ls.length - 1) * lh) / 2;
    ls.forEach((s, i) => x.fillText(s, 380, y0 + i * lh));
    return c;
  }
  function setBtn(mesh, cv, w) {
    if (mesh.material.map) mesh.material.map.dispose();
    mesh.material.map = SV.tex(cv);
    mesh.material.needsUpdate = true;
    mesh.scale.set(w, (w * cv.height) / cv.width, 1);
  }

  // 把一份排好的內容畫到牌面上（太長就等比縮小）
  function paintCard(p, dark, stamp) {
    const x = frontCv.getContext('2d');
    x.clearRect(0, 0, CW, CH);
    SV.roundRect(x, 3, 3, CW - 6, CH - 6, 26);
    x.fillStyle = dark ? '#16120d' : '#f4ecd9';
    x.fill();
    x.lineWidth = 6; x.strokeStyle = dark ? '#E8C56B' : '#2B2520'; x.stroke();
    x.lineWidth = 2; x.strokeStyle = dark ? 'rgba(232,197,107,0.4)' : 'rgba(43,37,32,0.35)';
    SV.roundRect(x, 22, 22, CW - 44, CH - 44, 14); x.stroke();
    const availH = CH - 70, s = Math.min(1, availH / p.y);
    x.drawImage(p.c, 0, 0, CW, p.y, (CW * (1 - s)) / 2, 34 + (availH - p.y * s) * 0.28, CW * s, p.y * s);
    if (stamp) {
      x.save();
      x.translate(CW - 150, 118); x.rotate(-0.16);
      x.strokeStyle = dark ? 'rgba(232,90,82,0.9)' : 'rgba(179,38,30,0.85)'; x.lineWidth = 6;
      x.strokeRect(-78, -38, 156, 76);
      x.fillStyle = x.strokeStyle; x.font = SV.font(46, 900); x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(stamp, 0, 4);
      x.restore();
    }
    frontTex.needsUpdate = true;
  }
  function cardPanel(dark) {
    const p = new SV.Panel(CW, dark ? 'dark' : 'note');
    p.pad = 78; p.y = 40;
    return p;
  }
  function drawEvent(c) {
    const p = cardPanel(c.dark);
    let txt = c.text;
    if (c.alt && S.flags[c.alt.flag]) txt = c.alt.text;
    if (c.id === '27' && S.flags.precedent) txt = c.ptext;
    if (c.id === '30' && S.rhe >= 5) txt += '\n' + c.audit;
    p.text(`${S.year}　${eraName(S.year)}`, 31, { color: p.t.mute, ls: 0.16 })
      .gap(6).title(c.title, 88).rule(c.dark ? 'rgba(232,197,107,0.5)' : 'rgba(43,37,32,0.4)')
      .gap(6).text(txt, 53, { lh: 1.75, weight: 700 });
    if (c.one) p.gap(20).text('（本件無可選擇之處。）', 34, { color: p.t.mute });
    paintCard(p, !!c.dark, '機密');
  }
  function drawRes(text) {
    const p = cardPanel(true);
    p.text('餘　韻', 30, { color: p.t.accent, ls: 0.3 }).rule('rgba(232,197,107,0.5)').gap(30).text(text, 56, { lh: 1.9, color: '#E4D9BD' });
    paintCard(p, true, null);
  }
  function drawCover() {
    const p = cardPanel(true);
    p.tag('縱谷無言・歷史模擬').gap(6).title('總督的算盤', 104)
      .text('花蓮高商「多元文化與文學」教學遊戲', 30, { color: p.t.accent })
      .rule('rgba(232,197,107,0.5)')
      .text(G.brief.replace('左滑駁回，右滑核准', '點左邊的鈕駁回，點右邊的鈕核准'), 35, { lh: 1.8 })
      .gap(20)
      .text(G.warn, 25, { color: p.t.mute, lh: 1.7 });
    if (best) p.gap(12).text(`本機最久紀錄：在任 ${best} 年`, 28, { color: p.t.accent, weight: 900 });
    paintCard(p, true, null);
  }
  // 數值列：比照原版放在公文上方——年份、年號、四條數值；另外標出數字與這一步的增減
  let shown = { t: 60, b: 62, a: 50, c: 40 }, delta = {}, turnNo = 0, best = 0;
  try { best = +localStorage.getItem('zdsp_best') || 0; } catch (e) { /* 與原版共用同一筆本機紀錄 */ }
  function drawHUD(preview) {
    const W = 1600, H = 400, x = hudCv.getContext('2d');
    x.clearRect(0, 0, W, H);
    SV.roundRect(x, 3, 3, W - 6, H - 6, 30);
    x.fillStyle = 'rgba(14,11,8,0.93)'; x.fill();
    x.lineWidth = 3; x.strokeStyle = 'rgba(232,197,107,0.5)'; x.stroke();
    x.textBaseline = 'middle'; x.textAlign = 'left';
    const yr = S ? S.year : 1896;
    x.fillStyle = '#E8C56B'; x.font = SV.font(124, 900);
    x.fillText(String(yr), 50, 108);
    x.fillStyle = '#A89C88'; x.font = SV.font(36, 700);
    x.fillText(eraName(yr), 56, 204);
    x.fillStyle = '#D8D0C0'; x.font = SV.font(36, 900);
    x.fillText(`在任第 ${yr - 1896 + 1} 年`, 56, 258);
    METERS.forEach(([k, lab], i) => {
      const bx = 430 + i * 288, v = S ? shown[k] : 50, low = (S ? S[k] : 50) <= 20, bw = 240;
      x.fillStyle = low ? '#E85A52' : '#F5F1EA'; x.font = SV.font(50, 900);
      x.fillText(lab, bx, 68);
      if (preview && preview.fx && preview.fx[k]) { x.fillStyle = '#E8C56B'; x.beginPath(); x.arc(bx + bw - 14, 66, 13, 0, PI * 2); x.fill(); }
      x.fillStyle = 'rgba(255,255,255,0.13)'; SV.roundRect(x, bx, 116, bw, 30, 15); x.fill();
      x.fillStyle = low ? '#E85A52' : '#E8C56B'; SV.roundRect(x, bx, 116, Math.max(30, (bw * v) / 100), 30, 15); x.fill();
      x.fillStyle = low ? '#E85A52' : '#F5F1EA'; x.font = SV.font(64, 900);
      x.fillText(String(Math.round(v)), bx, 204);
      const dl = delta[k];
      if (dl) { x.fillStyle = dl > 0 ? '#9CCB8A' : '#E85A52'; x.font = SV.font(38, 900); x.fillText((dl > 0 ? '▲ ' : '▼ ') + Math.abs(dl), bx + 110, 208); }
      if (low) { x.fillStyle = '#E85A52'; x.font = SV.font(30, 900); x.fillText('危險', bx, 262); }
    });
    x.fillStyle = 'rgba(232,197,107,0.35)'; x.fillRect(50, 306, W - 100, 2);
    x.fillStyle = '#A89C88'; x.font = SV.font(30, 700);
    x.fillText('東京的耐心、預算、軍警、「蕃地平穩」：任何一條歸零，你就下台。', 50, 350);
    x.textAlign = 'right';
    x.fillText((turnNo ? `第 ${turnNo} 件公文` : '') + (best ? `　本機最久紀錄：在任 ${best} 年` : ''), W - 50, 350);
    x.textAlign = 'left';
    hudTex.needsUpdate = true;
  }

  // 寬畫面與頭盔：按鈕放在牌的左右兩側；直式手機：放在牌的下方
  function layoutButtons() {
    const aspect = SV.mode === 'vr' ? 2 : SV.mode === 'ar' ? window.innerWidth / window.innerHeight : SV.camera.aspect;
    if (aspect > 1.15) {
      btnL.position.set(-0.76, 1.32, 0.2); btnL.rotation.set(0, 0.28, 0);
      btnR.position.set(0.76, 1.32, 0.2); btnR.rotation.set(0, -0.28, 0);
      btnOne.position.set(0.74, 1.32, 0.2); btnOne.rotation.set(0, -0.28, 0);
    } else {
      btnL.position.set(-0.37, 0.9, 0.3); btnL.rotation.set(-0.25, 0, 0);
      btnR.position.set(0.37, 0.9, 0.3); btnR.rotation.set(-0.25, 0, 0);
      btnOne.position.set(0, 0.9, 0.3); btnOne.rotation.set(-0.25, 0, 0);
    }
  }
  function setChoices(c) {
    [btnL, btnR, btnOne].forEach((b) => (b.visible = false));
    if (!c) return;
    layoutButtons();
    if (c.kind === 'cover') { setBtn(btnOne, pillBtn('', '就　任', '#8B2E2A'), 0.62); btnOne.visible = true; return; }
    if (c.kind === 'res') { setBtn(btnOne, pillBtn('', '繼　續', '#2B2520'), 0.62); btnOne.visible = true; return; }
    if (c.kind === 'end') { setBtn(btnOne, pillBtn('', '再任一次', '#8B2E2A'), 0.62); btnOne.visible = true; return; }
    if (c.one) { setBtn(btnOne, pillBtn('', c.one, '#2B2520'), 0.7); btnOne.visible = true; return; }
    setBtn(btnL, pillBtn('◀　駁回', c.L.lab, '#221C16'), 0.7);
    setBtn(btnR, pillBtn('核准　▶', c.R.lab, '#221C16'), 0.7);
    btnL.visible = btnR.visible = true;
  }

  function deal(draw, then) {
    busy = true;
    setChoices(null);
    draw();
    cardG.visible = true;
    cardG.position.copy(STACK);
    cardG.quaternion.copy(qStack);
    cardG.traverse((o) => { if (o.material) o.material.opacity = 1; });
    sfx('paper');
    SV.tween(0.72, (k) => {
      cardG.position.lerpVectors(STACK, SHOW, k);
      cardG.position.y += Math.sin(k * PI) * 0.16;
      cardG.quaternion.slerpQuaternions(qStack, qShow, k);
    }, () => { busy = false; then(); });
  }
  function fly(side, then) {
    busy = true;
    setChoices(null);
    const dir = side === 'L' ? -1 : side === 'R' ? 1 : 0;
    const p0 = cardG.position.clone();
    SV.tween(0.36, (k) => {
      cardG.position.set(p0.x + dir * 0.95 * k, p0.y + (dir ? 0.05 : -0.5) * k, p0.z - 0.1 * k);
      cardG.rotation.z = -dir * 0.42 * k;
      cardG.traverse((o) => { if (o.material) o.material.opacity = 1 - k; });
    }, () => { cardG.visible = false; busy = false; then(); });
  }
  // 原地翻面：換成餘韻
  function turnOver(draw, then) {
    busy = true;
    setChoices(null);
    let swapped = false;
    SV.tween(0.55, (k) => {
      cardG.rotation.set(-0.07, k * PI * 2, 0);
      if (!swapped && k > 0.5) { swapped = true; draw(); }
    }, () => { cardG.quaternion.copy(qShow); busy = false; then(); });
  }

  function nextTurn() {
    if (S.over) return;
    const c = pickCard();
    S.cur = c;
    turnNo++;
    drawHUD(null);
    deal(() => drawEvent(c), () => { phase = 'card'; setChoices(c); });
  }
  function choose(side) {
    if (busy || !S || S.over || phase !== 'card') return;
    const c = S.cur;
    sfx(c.one ? 'stamp' : 'paper');
    const before = { t: S.t, b: S.b, a: S.a, c: S.c };
    const r = applyChoice(side);
    delta = {};
    METERS.forEach(([k]) => { delta[k] = S[k] - before[k]; });
    const from = Object.assign({}, shown);
    SV.tween(0.55, (kk) => { METERS.forEach(([k]) => { shown[k] = from[k] + (S[k] - from[k]) * kk; }); drawHUD(null); });
    if (r.end) return fly(side, () => finish(r.end));
    if (r.res) {
      phase = 'res';
      S.lastSide = side;
      return turnOver(() => drawRes(r.res), () => setChoices({ kind: 'res' }));
    }
    fly(side, nextTurn);
  }
  function onOne() {
    if (busy) return;
    if (phase === 'idle' || phase === 'end') return start();
    if (phase === 'res') { sfx('paper'); return fly(S.lastSide, nextTurn); }
    if (phase === 'card' && S.cur.one) choose('O');
  }

  function start() {
    if (ledger) { root.remove(ledger); SV.disposeTree(ledger); ledger = null; }
    S = newState();
    shown = { t: S.t, b: S.b, a: S.a, c: S.c };
    delta = {};
    turnNo = 0;
    hud.visible = true;
    music(true);
    if (cardG.visible) fly('O', nextTurn); else nextTurn();
  }
  function finish(key) {
    S.over = true;
    phase = 'end';
    try { if (S.year - 1896 > best) { best = S.year - 1896; localStorage.setItem('zdsp_best', best); } } catch (e) { /* 存不了就只在這次有效 */ }
    const e = G.endings[key], yrs = S.year - 1896;
    const p = new SV.Panel(1000, 'dark');
    p.text('【' + e[0] + '】', 70, { weight: 900, color: p.t.accent, align: 'center', ls: 0.12 })
      .gap(6).text(e[1], 30, { color: p.t.sub, align: 'center', lh: 1.8 })
      .gap(8).text(S.tru > S.rhe ? '檔案註記：他至少寫下了實情。' : S.rhe > S.tru ? '檔案註記：他的報告，文情並茂。' : '檔案，沒有對他多說什麼。', 28, { color: '#B3A17D', align: 'center' })
      .rule()
      .text(`在任：${yrs} 年（1896–${S.year}）`, 31, { lh: 1.7 })
      .text(`你核准滅社：${S.cnt.massacre} 社${S.cnt.massacre ? '（七腳川）' : ''}`, 31, { lh: 1.7 })
      .text(`你核准全面收繳獵槍：${S.cnt.confiscate ? '是' : '否'}`, 31, { lh: 1.7 })
      .text(`你核准集團移住：${S.cnt.relocate} 村`, 31, { lh: 1.7 })
      .text(`你默許誘殺：${S.cnt.lure} 次`, 31, { lh: 1.7 })
      .text(`你「選擇不看」：${S.sil} 次`, 31, { lh: 1.7 });
    if (S.erase.length) p.text('被改寫的：' + S.erase.join('、'), 31, { lh: 1.7 });
    p.text('陣亡的人伕，不在上列任何統計。', 27, { color: p.t.mute })
      .rule()
      .text('整場遊戲，你聽到族人自己說話的次數：0。', 34, { weight: 900 })
      .text('最接近的一次，是通譯留下的一行極短紀錄——原話沒有被完整保存。', 27, { color: p.t.mute })
      .rule()
      .text('這不是遊戲的缺陷。這就是檔案的樣子。\n公文、戰報、統計表——歷史，就是從這樣的紙堆裡寫出來的。\n要把「人」從紙堆裡找回來，得有人去找口述、地名、和記憶。\n那就是你們這學期在做的事。', 31, { lh: 1.8, color: '#F5F1EA', weight: 900 })
      .gap(14).text(G.sources, 20, { color: '#8B7E68', lh: 1.7 });
    const cv = p.finish();
    let w = 1.02, h = (w * cv.height) / cv.width;
    if (h > 1.3) { w *= 1.3 / h; h = 1.3; }
    ledger = SV.panelMesh(cv, w);
    ledger.position.set(0, 0.93 + h / 2, 0.16);
    ledger.rotation.x = -0.05;
    root.add(ledger);
    hud.visible = false;
    sfx('stamp');
    setChoices({ kind: 'end' });
  }

  // ---------- 建構 ----------
  SV.buildGame = function () {
    G = SV.D.game;
    if (!G) return;
    G.deck.forEach((c) => (byId[c.id] = c));
    const room = SV.room, d = SV.DIM.teacher;
    root = new T.Group();
    root.position.set(d.x, 0, d.z);
    room.group.add(root);
    // 還沒走進任何一個事件之前，桌上不擺出遊戲：先知道發生過什麼事，再坐上那張桌子
    root.visible = false;
    SV.gameReveal = () => { SV.gameOn = root.visible = true; };

    // 牌堆
    const stack = new T.Mesh(new T.BoxGeometry(0.38, 0.07, 0.52), new T.MeshStandardMaterial({ color: 0xe9dfc8, roughness: 0.8 }));
    stack.position.set(STACK.x, 0.8, STACK.z);
    stack.rotation.y = 0.12;
    root.add(stack);
    const bc = SV.canvas(CW / 2, CH / 2), bx = bc.getContext('2d');
    bx.fillStyle = '#6f1f1c'; bx.fillRect(0, 0, bc.width, bc.height);
    bx.strokeStyle = '#E8C56B'; bx.lineWidth = 5; bx.strokeRect(22, 22, bc.width - 44, bc.height - 44);
    bx.lineWidth = 2; bx.strokeRect(36, 36, bc.width - 72, bc.height - 72);
    bx.fillStyle = '#E8C56B'; bx.textAlign = 'center'; bx.textBaseline = 'middle';
    bx.font = SV.font(64, 900); bx.fillText('總督的算盤', bc.width / 2, bc.height / 2 - 30);
    bx.font = SV.font(30, 700); bx.fillText('機　密　公　文', bc.width / 2, bc.height / 2 + 44);
    const backTex = SV.tex(bc);
    const top = new T.Mesh(new T.PlaneGeometry(0.36, 0.5), basic({ map: backTex }));
    top.rotation.set(-PI / 2, 0, 0.12);
    top.position.set(STACK.x, 0.8365, STACK.z);
    root.add(top);

    // 牌
    frontCv = SV.canvas(CW, CH);
    frontTex = SV.tex(frontCv);
    cardG = new T.Group();
    front = new T.Mesh(new T.PlaneGeometry(CARD_W, CARD_H), basic({ map: frontTex, transparent: true }));
    front.position.z = 0.003;
    const back = new T.Mesh(new T.PlaneGeometry(CARD_W, CARD_H), basic({ map: backTex, transparent: true }));
    back.rotation.y = PI;
    back.position.z = -0.003;
    cardG.add(front, back);
    root.add(cardG);

    // 年份與四條數值
    hudCv = SV.canvas(1600, 400);
    hudTex = SV.tex(hudCv);
    hud = new T.Mesh(new T.PlaneGeometry(1.5, 0.375), basic({ map: hudTex, transparent: true }));
    hud.position.set(0, 2.21, 0.1);
    hud.visible = false;
    root.add(hud);

    const mkBtn = (x) => {
      const b = new T.Mesh(new T.PlaneGeometry(1, 1), basic({ transparent: true }));
      b.position.set(x, 0.9, 0.3);
      b.rotation.x = -0.25;
      b.visible = false;
      root.add(b);
      return b;
    };
    btnL = mkBtn(-0.37); btnR = mkBtn(0.37); btnOne = mkBtn(0);
    SV.hot(btnL, '駁回', () => choose('L'));
    SV.hot(btnR, '核准', () => choose('R'));
    SV.hot(btnOne, '確定', onOne);
    btnL.userData.hot.onHover = (on) => { if (S && phase === 'card' && !S.cur.one) drawHUD(on ? S.cur.L : null); };
    btnR.userData.hot.onHover = (on) => { if (S && phase === 'card' && !S.cur.one) drawHUD(on ? S.cur.R : null); };
    const stop = {
      id: 'game', label: '總督的算盤', world: 'room', say: '公文一張一張送到桌上：點左邊駁回，點右邊核准',
      onGo: SV.gameReveal,
      get view() { // 直式畫面站遠一點，才看得到牌下方的按鈕
        const narrow = SV.camera.aspect < 1.15;
        return { x: d.x, z: d.z + (narrow ? 2.45 : 1.8), yaw: 0, pitch: narrow ? 0 : 0.07 };
      },
    };
    SV.onUpdate(() => { if (btnL.visible || btnOne.visible) layoutButtons(); });
    const toDesk = () => SV.gotoStop(stop);
    const nearDesk = () => { const h = SV.headPos(); return Math.hypot(h.x - d.x, h.z - (d.z + 1.9)) < 1.7; };
    // 比照原版的左滑、右滑：在桌前點牌的左半邊是駁回、右半邊是核准；鍵盤 ← → 與 Enter 也可以
    SV.hot(cardG, '公文：點左半邊駁回、右半邊核准', (hit) => {
      if (S && !S.over && phase === 'card' && !S.cur.one && hit && hit.point && nearDesk()) choose(cardG.worldToLocal(hit.point.clone()).x < 0 ? 'L' : 'R');
      else toDesk();
    });
    window.addEventListener('keydown', (ev) => {
      if (SV.mode !== 'screen' || SV.current !== 'room' || !nearDesk()) return;
      if (ev.code === 'ArrowLeft' || ev.code === 'ArrowRight') {
        if (S && !S.over && phase === 'card' && !S.cur.one) { ev.preventDefault(); ev.stopImmediatePropagation(); choose(ev.code === 'ArrowLeft' ? 'L' : 'R'); }
      } else if ((ev.code === 'Enter' || ev.code === 'Space') && btnOne.visible) { ev.preventDefault(); ev.stopImmediatePropagation(); onOne(); }
    }, true);
    SV.hot(stack, '公文桌：總督的算盤（歷史模擬遊戲）', toDesk);
    pickList = [btnL, btnR, btnOne, cardG, stack];
    pickList.forEach((o) => room.pick.push(o));
    SV.stops.splice(SV.stops.findIndex((s) => s.id === 'wall') + 1, 0, stop);

    drawHUD(null);
    drawCover();
    cardG.position.copy(SHOW);
    cardG.quaternion.copy(qShow);
    setChoices({ kind: 'cover' });
    const prevLeave = room.onLeave;
    room.onLeave = () => { music(false); if (prevLeave) prevLeave(); };
    room.onEnter = () => { if (S && !S.over) music(true); };

    // AR：把公文桌搬到眼前的真實桌面上
    const mapPick = SV.ar.pick, mapBegin = SV.ar.begin, mapEnd = SV.ar.end;
    let arG = null, home = null, arMode = 'map';
    const gameEnd = () => {
      if (!arG) return;
      home.parent.add(root);
      root.position.copy(home.pos);
      SV.scene.remove(arG);
      arG = null;
    };
    SV.ar.begin = () => { arMode = 'map'; SV.ar.pick = mapPick; mapBegin(); markAR(); };
    SV.ar.end = () => { if (arMode === 'room') SV.arRoom(false); gameEnd(); mapEnd(); arMode = 'map'; music(false); };
    SV.arMode = () => arMode;
    SV.arSwitch = (mode) => {
      if (SV.mode !== 'ar' || mode === arMode) return;
      if (arMode === 'room') SV.arRoom(false); else if (arMode === 'game') gameEnd(); else mapEnd();
      arMode = mode;
      if (mode !== 'map') SV.gameReveal();
      if (mode === 'game') {
        home = { parent: root.parent, pos: root.position.clone() };
        arG = new T.Group();
        SV.scene.add(arG);
        arG.add(root);
        root.position.set(0, 0, 0);
        arG.position.set(0, (SV.st.xrFloor ? 0 : -1.6) - 0.3, -1.3);
        SV.ar.pick = pickList;
      } else if (mode === 'room') { // 在 403 教室現場，一比一疊在真實教室上
        SV.ar.pick = SV.room.pick;
        SV.arRoom(true);
      } else {
        SV.ar.pick = mapPick;
        mapBegin();
      }
      markAR();
    };
    function markAR() {
      const g1 = document.getElementById('arMap'), g2 = document.getElementById('arGame'), hint = document.getElementById('arHint');
      if (!g1) return;
      g1.classList.toggle('main', arMode === 'map');
      g2.classList.toggle('main', arMode === 'game');
      hint.textContent = arMode === 'map'
        ? '縱谷地圖浮在你前方約一公尺、桌面高度的位置。點地圖上的光柱看事件簡介。'
        : '公文浮在你前方。點「就任」開始，之後點左邊駁回、右邊核准。';
    }
    ['arMap', 'arGame', 'arExit'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('beforexrselect', (ev) => ev.preventDefault());
      if (id === 'arMap') el.addEventListener('click', () => SV.arSwitch('map'));
      if (id === 'arGame') el.addEventListener('click', () => SV.arSwitch('game'));
    });
  };

  // 與原版引擎逐局比對用：依指定的左右順序玩一局，回傳終局狀態
  SV.gameSim = function (seq) {
    const keep = S;
    S = newState();
    let end = null, i = 0, guard = 0;
    const log = [];
    while (!end && guard++ < 800) {
      S.cur = pickCard();
      const side = S.cur.one ? 'O' : seq[i++ % seq.length];
      log.push(S.cur.id + side);
      const r = applyChoice(side);
      if (r.end) end = r.end;
    }
    const out = [end, S.year, S.t, S.b, S.a, S.c, S.con, S.tru, S.rhe, S.sil, S.hat, log.length, log.join(' ')].join('|');
    S = keep;
    return out;
  };

  SV.gameState = () => ({ phase, busy, year: S ? S.year : null, over: S ? S.over : null, card: S && S.cur ? S.cur.id : null });

  // 自動對局檢查用（不影響畫面）：以隨機選擇跑完整局，回傳結局
  SV.gameSelfTest = function (n) {
    const keep = S, out = {};
    for (let i = 0; i < (n || 200); i++) {
      S = newState();
      let end = null, guard = 0;
      while (!end && guard++ < 400) {
        S.cur = pickCard();
        const r = applyChoice(S.cur.one ? 'O' : Math.random() < 0.5 ? 'L' : 'R');
        if (r.end) end = r.end;
      }
      out[end || 'stuck'] = (out[end || 'stuck'] || 0) + 1;
    }
    S = keep;
    return out;
  };
})();
