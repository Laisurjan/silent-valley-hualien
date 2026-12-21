/* 縱谷無言・虛實展間 — 動態與回饋：音效、懸浮光點、點選漣漪、滑過放大、探索進度
 * 全部是程序產生，不載入外部檔案。
 */
(function () {
  'use strict';
  const SV = window.SV, T = window.THREE;

  // ---------- 音效（WebAudio 合成） ----------
  let ac = null, muted = false;
  try { muted = localStorage.getItem('sv_muted') === '1'; } catch (e) { /* 無痕模式可能取不到 */ }
  function ctx() {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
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
    o.connect(g); g.connect(c.destination);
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
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t); src.stop(t + dur + 0.05);
  }
  SV.sfx = function (name) {
    if (muted) return;
    try {
      const t = ctx().currentTime;
      if (name === 'tap') tone(t, 520, 420, 0.09, 0.05);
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
      if (seen.has(id) || !SV.stops) return;
      const s = SV.stops.find((q) => q.id === id);
      if (!s) return;
      seen.add(id);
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
      if (acc > 0.4 && SV.mode !== 'ar') {
        acc = 0;
        SV.headPos(head);
        SV.stops.forEach((s) => {
          if (s.world !== SV.current) return;
          if (s.world !== 'room') return SV.quest.visit(s.id);
          const v = s.view;
          if (v && Math.hypot(head.x - v.x, head.z - v.z) < 1.25) SV.quest.visit(s.id);
        });
      }
    });
    const btn = document.getElementById('btnSnd');
    if (btn) {
      const paint = () => { btn.textContent = muted ? '音效：關' : '音效：開'; };
      paint();
      btn.addEventListener('click', () => {
        muted = !muted;
        try { localStorage.setItem('sv_muted', muted ? '1' : '0'); } catch (e) { /* 存不了就只在這次有效 */ }
        paint();
        if (!muted) SV.sfx('select');
      });
    }
  };
})();
