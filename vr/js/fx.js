/* 縱谷無言・虛實展間 — 動態與回饋：音效、懸浮光點、點選漣漪、滑過放大、探索進度
 * 全部是程序產生，不載入外部檔案。
 */
(function () {
  'use strict';
  const SV = window.SV, T = window.THREE, PI = Math.PI;

  // ---------- 音效（WebAudio 合成） ----------
  let ac = null, muted = false, sfxBus = null;
  // 音量：音樂（歷史層配樂、遊戲配樂）與音效（環境音、操作音、遊戲的紙張與蓋章聲）分開調，預設各 70%
  const vol = (SV.vol = { music: 0.7, sfx: 0.7 });
  try { const v = JSON.parse(localStorage.getItem('sv_vol') || 'null'); if (v) { vol.music = Math.min(1, Math.max(0, +v.music)); vol.sfx = Math.min(1, Math.max(0, +v.sfx)); } } catch (e) { /* 用預設值 */ }
  SV.volHooks = [];
  SV.setVol = function (key, v) { // 頭盔選單用
    vol[key] = Math.min(1, Math.max(0, Math.round(v * 10) / 10));
    try { localStorage.setItem('sv_vol', JSON.stringify(vol)); } catch (e) { /* 存不了就只在這次有效 */ }
    applyVol();
    const m = { music: 'volMusic', sfx: 'volSfx' }[key], el = document.getElementById(m);
    if (el) { el.value = Math.round(vol[key] * 100); document.getElementById(m + 'N').textContent = el.value; }
  };
  function applyVol() {
    if (sfxBus) sfxBus.gain.value = vol.sfx;
    SV.volHooks.forEach((fn) => fn());
  }
  try { muted = localStorage.getItem('sv_muted') === '1'; } catch (e) { /* 無痕模式可能取不到 */ }
  function ctx() {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); sfxBus = ac.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(ac.destination); }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(t, f0, f1, dur, vol, type) {
    const c = ctx(), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.04, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function sweep(t, f0, f1, dur, vol) {
    const c = ctx(), len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.1;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(sfxBus);
    src.start(t); src.stop(t + dur + 0.05);
  }
  SV.sfx = function (name) {
    if (muted) return;
    try {
      const t = ctx().currentTime;
      if (name === 'step') { // 腳步：教室是木地板的悶響，展間是踩在紙與土上的沙沙聲
        const wood = SV.current === 'room' && (SV.room.dusk || 0) < 0.5, k = 0.85 + Math.random() * 0.3;
        if (wood) { tone(t, 128 * k, 62 * k, 0.1, 0.05); sweep(t, 700 * k, 300, 0.05, 0.018); }
        else sweep(t, 1500 * k, 420 * k, 0.15, 0.022);
      } else if (name === 'tap') tone(t, 520, 420, 0.09, 0.05);
      else if (name === 'select') { tone(t, 523, 523, 0.14, 0.05, 'triangle'); tone(t + 0.07, 784, 784, 0.2, 0.045, 'triangle'); }
      else if (name === 'whoosh') { sweep(t, 260, 2600, 0.75, 0.13); tone(t, 110, 55, 0.7, 0.05); }
      else if (name === 'arrive') [392, 523.25, 659.25].forEach((f, i) => tone(t + i * 0.09, f, f, 1.3, 0.035));
      else if (name === 'dusk') { tone(t, 196, 98, 1.5, 0.06); sweep(t, 900, 220, 1.3, 0.05); [293.66, 440].forEach((f, i) => tone(t + 0.5 + i * 0.16, f, f, 1.6, 0.025)); }
      else if (name === 'dawn') { sweep(t, 300, 1400, 0.9, 0.04); tone(t, 220, 330, 0.8, 0.03); }
      else if (name === 'found') [659.25, 783.99, 987.77].forEach((f, i) => tone(t + i * 0.08, f, f, 0.35, 0.04, 'triangle'));
    } catch (e) { /* 沒有音訊裝置時靜音 */ }
  };

  // ---------- 懸浮光點 ----------
  // box: {x,y,z 中心, sx,sy,sz 半徑}；回傳 material 以便外部調整透明度
  SV.motes = function (parent, n, box, color, size, additive) {
    const pos = new Float32Array(n * 3), seed = new Float32Array(n * 3), r = SV.rng(n * 7 + 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = box.x + (r() * 2 - 1) * box.sx;
      pos[i * 3 + 1] = box.y + (r() * 2 - 1) * box.sy;
      pos[i * 3 + 2] = box.z + (r() * 2 - 1) * box.sz;
      seed[i * 3] = r() * 6.28; seed[i * 3 + 1] = 0.04 + r() * 0.1; seed[i * 3 + 2] = 0.3 + r() * 0.9;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const mat = new T.PointsMaterial({
      size: size || 0.035, map: SV.radialTex('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64), color,
      transparent: true, opacity: 1, depthWrite: false, sizeAttenuation: true, toneMapped: false,
      blending: additive === false ? T.NormalBlending : T.AdditiveBlending,
    });
    mat.onBeforeCompile = (sh) => { // 飄到眼前的光點不要變成一大團
      sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize = min(gl_PointSize, 22.0);\n#include <logdepthbuf_vertex>');
    };
    const pts = new T.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 8;
    parent.add(pts);
    const top = box.y + box.sy, bot = box.y - box.sy;
    pts.userData.step = (dt, t) => {
      if (mat.opacity < 0.01) return;
      for (let i = 0; i < n; i++) {
        const a = seed[i * 3], vy = seed[i * 3 + 1], w = seed[i * 3 + 2];
        pos[i * 3] += Math.sin(t * w + a) * 0.06 * dt;
        pos[i * 3 + 2] += Math.cos(t * w * 0.8 + a) * 0.06 * dt;
        pos[i * 3 + 1] += vy * dt;
        if (pos[i * 3 + 1] > top) pos[i * 3 + 1] = bot;
      }
      geo.attributes.position.needsUpdate = true;
    };
    return pts;
  };

  // ---------- 點選漣漪 ----------
  const ringGeo = new T.RingGeometry(0.42, 0.5, 48);
  SV.ripple = function (p, color) {
    const m = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: color || 0xe8c56b, transparent: true, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, p.y + 0.02, p.z);
    SV.scene.add(m);
    SV.tween(0.6, (k) => { m.scale.setScalar(0.25 + k * 1.1); m.material.opacity = 1 - k; }, () => { SV.scene.remove(m); m.material.dispose(); });
  };

  // ---------- 滑過放大（hot.grow 指到要放大的物件） ----------
  const growing = new Set();
  SV.fxHover = function (hot, on) {
    const o = hot && hot.grow;
    if (!o) return;
    if (!o.userData.base) { o.userData.base = o.scale.clone(); o.userData.g = 1; }
    o.userData.gt = on ? 1.045 : 1;
    growing.add(o);
  };

  // ---------- 探索進度 ----------
  const seen = new Set();
  SV.quest = {
    seen,
    visit(id) {
      if (seen.has(id) || !SV.stops || SV.introOn) return;
      const s = SV.stops.find((q) => q.id === id);
      if (!s) return;
      seen.add(id);
      if (s.world !== 'room' && SV.gameReveal) SV.gameReveal();
      if (SV.markNext) SV.markNext();
      const chip = document.querySelector(`#nav .chip[data-id="${id}"]`);
      if (chip) chip.classList.add('seen');
      const el = document.getElementById('quest');
      if (el) { el.textContent = `探索 ${seen.size} / ${SV.stops.length}`; el.classList.add('bump'); setTimeout(() => el.classList.remove('bump'), 500); }
      if (seen.size > 1) {
        SV.sfx('found');
        if (seen.size === SV.stops.length) SV.say('每一處都走過了。謝謝你把這條縱谷走完一遍。', 7000);
        else SV.say(`發現：${s.label}（${seen.size} / ${SV.stops.length}）`, 2600);
      }
    },
  };

  // ---------- 環境音與氛圍音（全部即時合成；不模擬任何族群的樂器或歌謠，只用自然聲與中性長音） ----------
  // 教室：很輕的空間底噪。歷史層：風、遠處溪水、低沉長音、偶爾一兩聲清亮的泛音。
  // 展間各有聲景：大港口是海浪，太魯閣是峽谷的風，大分是山風，七腳川是平原的風與蟲鳴。
  // 做法：立體聲噪音源＋殘響（程式產生的脈衝響應）＋壓縮器，讓聲音有空間感；
  // 風是兩層、濾波頻率不規則飄移的陣風；溪水是低頻水流加上大量隨機的水滴泛音；
  // 海浪是一波一波湧上、碎開、退去的事件，不是固定週期；蟲鳴是一串串短促的顫音。
  // 歷史層另外墊一層音樂：沿用本專案既有的配樂 outputs/Sealed Register.mp3（與「總督的算盤」同一首）。
  const amb = { on: false, g: {}, master: null, next: {}, bed: null, bedVol: 0 };
  const MIX = {
    day: { room: 0.5 },
    dusk: { wind: 0.5, water: 0.3, chime: 0.6, bed: 0.26 },
    cepo: { waves: 1, wind: 0.25, drone: 0.2 },
    truku: { wind: 1, drone: 0.28 }, // 峽谷的風：同一段山風錄音放慢、壓低，聽起來較深、較空
    dafen: { wind: 0.9, drone: 0.35, chime: 0.5 },
    cikasuan: { wind: 0.35, insects: 0.6, drone: 0.15 },
  };
  const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
  function ambStart() {
    if (amb.on) return;
    let c;
    try { c = ctx(); } catch (e) { return; }
    amb.on = true;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.4;
    comp.connect(c.destination);
    amb.master = c.createGain(); amb.master.gain.value = 0; amb.master.connect(comp);
    SV.muted = () => muted;
    // 殘響：3.8 秒、立體聲、指數衰減的噪音當脈衝響應
    const irLen = Math.floor(c.sampleRate * 3.8), ir = c.createBuffer(2, irLen, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 2.8); }
    const conv = c.createConvolver(); conv.buffer = ir;
    amb.conv = conv;
    const wet = c.createGain(); wet.gain.value = 0.5; conv.connect(wet); wet.connect(amb.master);
    // 立體聲噪音（左右聲道各自獨立，聽起來才有寬度）
    const nLen = c.sampleRate * 6, buf = c.createBuffer(2, nLen, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let last = 0; for (let i = 0; i < nLen; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.6 + last * 14; } } // 白噪音混一點棕噪音，低頻比較厚
    const bus = (name, send) => {
      const g = c.createGain(); g.gain.value = 0; g.connect(amb.master);
      if (send) { const sg = c.createGain(); sg.gain.value = send; g.connect(sg); sg.connect(conv); }
      amb.g[name] = g;
      return g;
    };
    const layer = (to, filters, vol) => {
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = rnd(0.7, 1.3); src.loopStart = rnd(0, 2);
      let node = src; const fs = [];
      filters.forEach(([type, freq, q]) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7; node.connect(f); node = f; fs.push(f); });
      const g = c.createGain(); g.gain.value = vol; node.connect(g); g.connect(to);
      src.start(0, rnd(0, 5));
      return { g, f: fs[0], vol };
    };
    layer(bus('room'), [['lowpass', 150]], 0.06);
    const wb = bus('wind', 0.2);
    amb.windA = layer(wb, [['bandpass', 380, 0.6], ['lowpass', 1600]], 0.17);
    amb.windB = layer(wb, [['bandpass', 950, 1.6]], 0.045);
    const wt = bus('water', 0.15);
    layer(wt, [['bandpass', 320, 0.5]], 0.07);
    layer(wt, [['highpass', 1800], ['lowpass', 6000]], 0.022);
    const wv = bus('waves', 0.25);
    layer(wv, [['lowpass', 380]], 0.06);
    amb.surge = layer(wv, [['lowpass', 500, 0.3]], 0.0001);
    bus('insects', 0.1);
    bus('chimeBus', 0.9);
    const dr = bus('drone', 0.7), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420; lp.connect(dr);
    [[55, 0], [55.3, 0], [82.4, 4], [110, -5], [164.8, 3], [165.4, -3]].forEach(([f, det]) => {
      const o = c.createOscillator(), og = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; og.gain.value = 0.02;
      const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = rnd(0.02, 0.07); lg.gain.value = 0.012; l.connect(lg); lg.connect(og.gain); l.start();
      o.connect(og); og.connect(lp); o.start();
    });
    try { amb.bed = new Audio('../outputs/Sealed%20Register.mp3'); amb.bed.loop = true; amb.bed.volume = 0; amb.bed.preload = 'none'; } catch (e) { amb.bed = null; }
  }
  const pan = (c, node, to) => { if (!c.createStereoPanner) return node.connect(to); const pn = c.createStereoPanner(); pn.pan.value = rnd(-0.8, 0.8); node.connect(pn); pn.connect(to); };
  function ambEvents(t, mix) {
    const c = ac, now = c.currentTime, due = (k, lo, hi) => { if (t < (amb.next[k] || 0)) return false; amb.next[k] = t + rnd(lo, hi); return true; };
    if ((mix.wind || 0) > 0.05 && due('gust', 3, 7)) { // 陣風：音高與音量不規則飄移
      const d = rnd(2.5, 6);
      amb.windA.f.frequency.linearRampToValueAtTime(rnd(240, 760), now + d);
      amb.windA.g.gain.linearRampToValueAtTime(amb.windA.vol * rnd(0.45, 1.5), now + d);
      amb.windB.f.frequency.linearRampToValueAtTime(rnd(650, 1700), now + d);
      amb.windB.g.gain.linearRampToValueAtTime(amb.windB.vol * rnd(0.1, 1.9), now + d);
    }
    if ((mix.water || 0) > 0.05) { // 溪水：每 0.4 秒排十幾顆水滴泛音
      for (let i = 0; i < 14; i++) {
        const t0 = now + rnd(0, 0.42), f = rnd(480, 2600), o = c.createOscillator(), g = c.createGain(), len = rnd(0.03, 0.09);
        o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(f * rnd(1.15, 1.7), t0 + len);
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(rnd(0.004, 0.014), t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
        o.connect(g); pan(c, g, amb.g.water); o.start(t0); o.stop(t0 + len + 0.02);
      }
    }
    if ((mix.waves || 0) > 0.05 && due('surge', 8, 13)) { // 海浪：湧上 → 碎開 → 退去
      const up = rnd(2.2, 3.4), g = amb.surge.g.gain, f = amb.surge.f.frequency;
      g.cancelScheduledValues(now); f.cancelScheduledValues(now);
      g.setValueAtTime(0.0001, now); g.exponentialRampToValueAtTime(0.3, now + up); g.exponentialRampToValueAtTime(0.11, now + up + 1.6); g.exponentialRampToValueAtTime(0.0001, now + up + 6.5);
      f.setValueAtTime(320, now); f.exponentialRampToValueAtTime(900, now + up); f.exponentialRampToValueAtTime(3600, now + up + 0.9); f.exponentialRampToValueAtTime(700, now + up + 6);
    }
    if ((mix.insects || 0) > 0.05 && due('chirp', 0.35, 1.5)) { // 蟲鳴：一串短促的顫音
      const f = rnd(4100, 4900), n = 3 + Math.floor(Math.random() * 4), o = c.createOscillator(), g = c.createGain(), v = rnd(0.006, 0.016);
      o.frequency.value = f; g.gain.setValueAtTime(0.0001, now);
      for (let i = 0; i < n; i++) { const t0 = now + i * 0.048; g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.008); g.gain.linearRampToValueAtTime(0.0001, t0 + 0.03); }
      o.connect(g); pan(c, g, amb.g.insects); o.start(now); o.stop(now + n * 0.048 + 0.05);
    }
    if ((mix.chime || 0) > 0.3 && due('chime', 6, 14)) { // 遠處的泛音，帶長殘響
      const notes = [293.66, 349.23, 440, 523.25, 587.33], n = Math.random() > 0.6 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const f = notes[Math.floor(Math.random() * notes.length)], t0 = now + i * rnd(0.5, 1.1), g = c.createGain();
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.022, t0 + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 5);
        [1, 2.01, 3.02].forEach((m, k) => { const o = c.createOscillator(), og = c.createGain(); o.frequency.value = f * m; og.gain.value = [1, 0.22, 0.07][k]; o.connect(og); og.connect(g); o.start(t0); o.stop(t0 + 5.2); });
        pan(c, g, amb.g.chimeBus);
      }
    }
  }
  // 實地錄音（vr/audio/，CC0）：走到需要的場景才載入；載好後取代同名的合成層，載不到就繼續用合成的。
  const SAMPLES = { wind: 'audio/wind.mp3', water: 'audio/stream.mp3', waves: 'audio/waves.mp3', insects: 'audio/crickets.mp3' };
  const smp = {};
  function smpLoad(name) {
    const c = ac, st = (smp[name] = { state: 'loading', g: null });
    fetch(SAMPLES[name]).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((ab) => new Promise((res, rej) => c.decodeAudioData(ab, res, rej)))
      .then((src) => {
        // 頭尾等功率交叉淡化 2.5 秒，接成沒有接點的循環；再把音量校正到同一個響度
        const xf = Math.min(Math.floor(c.sampleRate * 2.5), Math.floor(src.length / 4)), len = src.length - xf;
        const out = c.createBuffer(src.numberOfChannels, len, src.sampleRate);
        let sum = 0;
        for (let ch = 0; ch < src.numberOfChannels; ch++) {
          const a = src.getChannelData(ch), o = out.getChannelData(ch);
          for (let i = 0; i < len; i++) {
            if (i < xf) { const th = (i / xf) * Math.PI / 2; o[i] = a[i] * Math.sin(th) + a[len + i] * Math.cos(th); } else o[i] = a[i];
            sum += o[i] * o[i];
          }
        }
        const rms = Math.sqrt(sum / (len * src.numberOfChannels)) || 0.01;
        const node = c.createBufferSource(); node.buffer = out; node.loop = true;
        st.node = node;
        const trim = c.createGain(); trim.gain.value = Math.min(10, 0.075 / rms);
        st.g = c.createGain(); st.g.gain.value = 0;
        // 聲音有方向：海、溪、風從畫的那一側來，轉頭時左右聲道跟著變
        st.pan = c.createStereoPanner ? c.createStereoPanner() : null;
        if (st.pan) { node.connect(trim); trim.connect(st.pan); st.pan.connect(st.g); } else { node.connect(trim); trim.connect(st.g); }
        st.g.connect(amb.master);
        const sg = c.createGain(); sg.gain.value = 0.12; st.g.connect(sg); sg.connect(amb.conv);
        node.start();
        st.state = 'ready';
      })
      .catch(() => { st.state = 'failed'; });
  }

  function ambUpdate(t) {
    if (!amb.on) return;
    const now = ac.currentTime;
    let mix = {};
    if (SV.mode !== 'ar') {
      if (SV.current === 'room') {
        const f = SV.room.dusk || 0;
        Object.keys(MIX.day).forEach((k) => { mix[k] = (mix[k] || 0) + MIX.day[k] * (1 - f); });
        Object.keys(MIX.dusk).forEach((k) => { mix[k] = (mix[k] || 0) + MIX.dusk[k] * f; });
      } else mix = MIX[SV.current] || {};
    }
    const synth = Object.assign({}, mix); // 合成層實際要出多少：有錄音可用的就讓給錄音
    Object.keys(SAMPLES).forEach((k) => {
      const want = mix[k] || 0, st = smp[k];
      if (!st) { if (want > 0.02) smpLoad(k); return; }
      if (st.state === 'ready') { st.g.gain.setTargetAtTime(want, now, 0.9); synth[k] = 0; }
      if (st.pan) st.pan.pan.setTargetAtTime(Math.sin(SV.headYaw() - (SV.current === 'room' ? PI / 2 : 0)) * (k === 'insects' ? 0.2 : 0.45), now, 0.25);
      if (k === 'wind' && st.state === 'ready') st.node.playbackRate.setTargetAtTime(SV.current === 'truku' ? 0.76 : 1, now, 0.6);
    });
    ['room', 'wind', 'water', 'waves', 'insects', 'drone'].forEach((k) => amb.g[k].gain.setTargetAtTime(synth[k] || 0, now, 0.9));
    amb.g.chimeBus.gain.setTargetAtTime(mix.chime ? 1 : 0, now, 0.9);
    // 遊戲配樂或 AI 口述導覽在播時，環境音退到後面，墊底音樂停下
    const busy = (SV.bgmPlaying && SV.bgmPlaying()) || (SV.guidePlaying && SV.guidePlaying());
    amb.master.gain.setTargetAtTime(muted ? 0 : (busy ? 0.3 : 0.9) * vol.sfx, now, 0.3);
    if (!muted) ambEvents(t, synth);
    if (amb.bed) {
      const want = muted || busy ? 0 : mix.bed || 0;
      amb.bedVol += Math.max(-0.035, Math.min(0.02, want - amb.bedVol));
      amb.bed.volume = Math.max(0, Math.min(1, amb.bedVol * vol.music));
      if (amb.bedVol > 0.01 && vol.music > 0.01 && amb.bed.paused) amb.bed.play().catch(() => {});
      else if (amb.bedVol <= 0.01 && !amb.bed.paused) amb.bed.pause();
    }
  }

  SV.ambState = () => (amb.on ? { state: ac.state, master: +amb.master.gain.value.toFixed(2), wind: +amb.g.wind.gain.value.toFixed(2), room: +amb.g.room.gain.value.toFixed(2), samples: Object.keys(smp).map((k) => k + ':' + smp[k].state + (smp[k].g ? '@' + smp[k].g.gain.value.toFixed(2) : '')).join(' '), bed: +amb.bedVol.toFixed(2), bedPlaying: !!amb.bed && !amb.bed.paused, waves: +amb.g.waves.gain.value.toFixed(2), drone: +amb.g.drone.gain.value.toFixed(2) } : null);

  SV.fxInit = function () {
    const head = new T.Vector3();
    let acc = 0;
    SV.onUpdate((dt, t) => {
      growing.forEach((o) => {
        o.userData.g += (o.userData.gt - o.userData.g) * Math.min(1, dt * 12);
        o.scale.copy(o.userData.base).multiplyScalar(o.userData.g);
        if (Math.abs(o.userData.g - o.userData.gt) < 0.001 && o.userData.gt === 1) growing.delete(o);
      });
      const w = SV.worlds[SV.current];
      if (w) w.group.traverse((o) => { if (o.isPoints && o.userData.step) o.userData.step(dt, t); });
      // 走到某一站附近就算到過
      acc += dt;
      if (acc > 0.4) ambUpdate(t);
      if (acc > 0.4 && SV.mode !== 'ar') {
        acc = 0;
        SV.headPos(head);
        SV.stops.forEach((s) => {
          if (s.world !== SV.current) return;
          if (s.world !== 'room') return SV.quest.visit(s.id);
          if (s.id === 'game' && !SV.gameOn) return;
          const v = s.view;
          const dy = v ? Math.abs(Math.atan2(Math.sin(SV.headYaw() - v.yaw), Math.cos(SV.headYaw() - v.yaw))) : 9; // 要站得夠近而且面向它才算看過
          if (v && dy < 0.7 && Math.hypot(head.x - v.x, head.z - v.z) < 0.8) SV.quest.visit(s.id);
        });
      }
    });
    // 瀏覽器規定要有使用者操作才能發聲：第一次點擊或按鍵時啟動環境音
    const kick = () => { ambStart(); window.removeEventListener('pointerdown', kick, true); window.removeEventListener('keydown', kick, true); };
    window.addEventListener('pointerdown', kick, true);
    window.addEventListener('keydown', kick, true);
    // 聲音面板：音樂、音效各一條音量，另有全部靜音
    const btn = document.getElementById('btnSnd'), panel = document.getElementById('sndPanel');
    if (btn && panel) {
      const mute = document.getElementById('sndMute'), rm = document.getElementById('volMusic'), rs = document.getElementById('volSfx');
      const paint = () => {
        btn.textContent = muted ? '聲音：關' : '聲音';
        mute.textContent = muted ? '已靜音（點一下開啟）' : '全部靜音';
        mute.classList.toggle('on', muted);
        rm.value = Math.round(vol.music * 100); rs.value = Math.round(vol.sfx * 100);
        document.getElementById('volMusicN').textContent = rm.value;
        document.getElementById('volSfxN').textContent = rs.value;
      };
      paint();
      btn.addEventListener('click', () => panel.classList.toggle('on'));
      mute.addEventListener('click', () => {
        muted = !muted;
        try { localStorage.setItem('sv_muted', muted ? '1' : '0'); } catch (e) { /* 存不了就只在這次有效 */ }
        paint(); applyVol();
        if (!muted) SV.sfx('select');
      });
      const onRange = (key, el) => el.addEventListener('input', () => {
        vol[key] = el.value / 100;
        try { localStorage.setItem('sv_vol', JSON.stringify(vol)); } catch (e) { /* 存不了就只在這次有效 */ }
        paint(); applyVol();
      });
      onRange('music', rm); onRange('sfx', rs);
      rs.addEventListener('change', () => SV.sfx('select'));
      document.getElementById('stage').addEventListener('pointerdown', () => panel.classList.remove('on'));
    }
  };
})();
