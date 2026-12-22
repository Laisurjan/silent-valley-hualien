/* 縱谷無言・虛實展間 — 引擎：繪製、移動、點選、VR／AR
 * 同一套場景三種看法：
 *   螢幕（滑鼠、鍵盤、觸控）→ 拖曳環顧、點地板走過去、點展件靠近
 *   VR（WebXR immersive-vr）→ 控制器或手勢射線點選、搖桿移動與轉向
 *   AR（WebXR immersive-ar）→ 把縱谷地圖放在眼前的真實空間裡
 */
(function () {
  'use strict';
  const SV = window.SV, T = window.THREE;
  const D = (SV.D = window.SV_DATA);
  const $ = (id) => document.getElementById(id);

  const EYE = 1.6;
  const PAPER = 0xf1e9d9;
  let renderer, scene, camera, rig, fadeMesh, reticle, tipMesh;
  const worlds = (SV.worlds = {});
  SV.current = 'room';
  SV.mode = 'screen';
  const st = (SV.st = { yaw: 0, pitch: 0, zoom: 1, fovMul: 1, baseFov: 68, busy: false, xrFloor: true });

  // ---------- 小工具 ----------
  const tweens = [];
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  SV.tween = function (dur, step, done) {
    const tw = { t: 0, dur: Math.max(0.001, dur), step, done };
    tweens.push(tw);
    return tw;
  };
  const updaters = [];
  SV.onUpdate = (fn) => updaters.push(fn);
  SV.smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

  let sayTimer = 0;
  SV.say = function (text, ms) {
    const el = $('say');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => el.classList.remove('on'), ms || 2600);
  };

  SV.hot = function (obj, label, onSelect) {
    obj.userData.hot = { label, onSelect };
    return obj;
  };

  const _v = new T.Vector3(), _v2 = new T.Vector3();
  SV.headPos = (out) => camera.getWorldPosition(out || new T.Vector3());
  SV.headYaw = function () {
    camera.getWorldDirection(_v);
    return Math.atan2(-_v.x, -_v.z);
  };
  SV.yawTo = (fx, fz, tx, tz) => Math.atan2(-(tx - fx), -(tz - fz));

  // ---------- 淡入淡出（螢幕與頭盔共用：包住鏡頭的小球） ----------
  SV.fade = function (to, ms, color) {
    return new Promise((res) => {
      const fu = fadeMesh.material.uniforms;
      if (color != null) fu.col.value.setHex(color);
      const from = fu.o.value;
      fadeMesh.visible = true;
      SV.tween(ms / 1000, (k) => { fu.o.value = from + (to - from) * k; }, () => {
        fadeMesh.visible = to > 0.001;
        res();
      });
    });
  };

  // ---------- 視角 ----------
  function placeHeadXR(x, z, yaw) {
    if (yaw != null) rig.rotation.y += yaw - SV.headYaw();
    rig.updateMatrixWorld(true);
    SV.headPos(_v);
    rig.position.x += x - _v.x;
    rig.position.z += z - _v.z;
    rig.updateMatrixWorld(true);
  }
  SV.placeHead = placeHeadXR;
  function setView(v) {
    st.vy = st.vp = 0; walked.set(1e9, 0, 0);
    if (SV.mode === 'screen') {
      rig.position.set(v.x, 0, v.z);
      if (v.yaw != null) st.yaw = v.yaw;
      st.pitch = v.pitch || 0;
    } else placeHeadXR(v.x, v.z, v.yaw);
  }
  let moveTw = null;
  SV.goto = function (v, dur) {
    if (st.busy) return;
    if (moveTw) { moveTw.t = moveTw.dur = 1e9; moveTw.step = () => {}; moveTw.done = null; moveTw = null; }
    if (SV.mode !== 'screen') {
      SV.fade(1, 110, 0x000000).then(() => { placeHeadXR(v.x, v.z, v.yaw); return SV.fade(0, 220); });
      return;
    }
    st.vy = st.vp = 0;
    const p0 = rig.position.clone(), y0 = st.yaw, t0 = st.pitch;
    let dy = v.yaw == null ? 0 : v.yaw - y0;
    dy = ((((dy + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
    const tp = v.pitch == null ? t0 : v.pitch;
    const dist = Math.hypot(v.x - p0.x, v.z - p0.z);
    const d = dur || Math.min(1.9, 0.55 + dist * 0.2 + Math.abs(dy) * 0.22);
    moveTw = SV.tween(d, (k) => {
      rig.position.x = p0.x + (v.x - p0.x) * k;
      rig.position.z = p0.z + (v.z - p0.z) * k;
      st.yaw = y0 + dy * k;
      st.pitch = t0 + (tp - t0) * k;
    }, () => { moveTw = null; });
  };

  // ---------- 閱讀面板 ----------
  // 站到剛好看得到整塊面板的距離：扣掉上方抬頭與下方站點列、閱讀列佔去的高度
  SV.fitView = function (it) {
    const fx = Math.sin(it.ry), fz = Math.cos(it.ry);
    let d = 2, pitch = 0.02;
    if (SV.mode === 'screen') {
      const H = $('stage').clientHeight || 800, top = 66, bot = 142, tan = Math.tan((st.baseFov * Math.PI) / 360);
      d = Math.max(1.3, (it.h / 2 / tan) * (H / Math.max(200, H - top - bot)) * 1.04, (it.w / 2 / (tan * camera.aspect)) * 1.05);
      d = Math.min(d, 3.9);
      pitch = Math.atan2(it.cy - EYE, d) - Math.atan(((bot - top) / H) * tan);
    }
    return { x: it.x + fx * d, z: it.z + fz * d, yaw: it.ry, pitch };
  };
  let focus = null;
  function setFocus(it) {
    // 走近後架頂標題會跟畫面上方的抬頭疊在一起，先收起來
    if (focus && focus.head) focus.head.visible = true;
    if (it && it.head) it.head.visible = camera.aspect < 1.1 && !it.map; // 直式畫面放得下，不用收
    document.body.classList.toggle('near', !!(it && it.head));
    focus = it;
    const w = worlds[SV.current], r = it ? it.route : w && w.route; // 在事件展間裡，沒靠近任何一頁時也留著 ← →，隨時接著看
    $('readbar').classList.toggle('on', !!(it || r));
    document.body.classList.toggle('reading', !!(it || r));
    $('rbRead').hidden = !it;
    if (it && r) r.last = it.no;
    $('rbPrev').hidden = $('rbNext').hidden = $('rbNo').hidden = !r;
    if (r) { const n = r.last || 0; $('rbNo').textContent = `${n} / ${r.length}`; $('rbPrev').disabled = n < 2; $('rbNext').disabled = n === r.length; $('rbNext').classList.toggle('first', !n); }
  }
  function turn(step) {
    const w = worlds[SV.current], r = focus ? focus.route : w && w.route, it = r && r[(r.last || 0) - 1 + step];
    if (it) SV.focusPanel(it);
  }
  SV.focusPanel = function (it) {
    if (st.busy) return;
    if (it.show) it.show();
    if (SV.mode === 'screen' && focus === it && !moveTw) return openReader(it); // 已經站在面前，再點一次就放大
    setZoom(1);
    const v = SV.fitView(it);
    // 同一座展架翻頁時，人已經站在前面就不用再走
    if (!(focus && focus !== it && !moveTw && Math.hypot(rig.position.x - v.x, rig.position.z - v.z) < 0.05 && Math.abs(st.yaw - v.yaw) < 0.05)) SV.goto(v);
    if (SV.mode === 'screen') setFocus(Object.assign(it, { sx: v.x, sz: v.z }));
  };
  // 放大閱讀：把同一塊面板的畫布放到網頁上，直接捲動看，內容與展場完全相同
  function openReader(it) {
    const box = $('readerPage');
    box.textContent = '';
    let cv = it.cv, re = null;
    if (it.redo) { // 同樣的文字重新排成直式一欄；窄螢幕再放大字級
      SV.panelZoom = $('stage').clientWidth < 700 ? 1.75 : 1;
      try { re = it.redo(); cv = re.cv; } finally { SV.panelZoom = 1; }
    }
    cv.style.cssText = 'display:block;width:100%;height:auto';
    box.appendChild(cv);
    if (it.map) { // 心智圖原圖另外放：字小的圖保持看得清楚的寬度，左右滑動看
      const wrap = document.createElement('div'), im = document.createElement('img');
      wrap.className = 'mapwrap';
      im.src = it.map.img;
      im.alt = it.label;
      if (it.map.h > it.map.w * 1.2) im.style.minWidth = '940px';
      wrap.appendChild(im);
      box.appendChild(wrap);
    }
    (it.btns || []).forEach((b0, i) => {
      const mk = re && re.marks[i], b = mk ? { mesh: b0.mesh, top: (mk.y + (mk.kind === 'audio' ? 70 : 60) * re.u) / cv.height, left: re.pad / cv.width, w: Math.min(0.85, ((mk.kind === 'link' ? 467 : 344) * re.u) / cv.width) } : b0;
      const el = document.createElement('button'), img = document.createElement('canvas');
      el.className = 'rbtn';
      el.setAttribute('aria-label', b.mesh.userData.hot.label);
      el.style.cssText = `left:${b.left * 100}%;top:${b.top * 100}%;width:${b.w * 100}%`;
      const paint = () => { const s = b.mesh.material.map.image; img.width = s.width; img.height = s.height; img.getContext('2d').drawImage(s, 0, 0); };
      paint();
      b.mesh.userData.onSwap = paint; // 播放／暫停的字樣跟著換
      el.appendChild(img);
      el.addEventListener('click', () => b.mesh.userData.hot.onSelect());
      box.appendChild(el);
    });
    $('reader').classList.add('on');
    $('reader').scrollTop = 0;
    $('readerClose').focus({ preventScroll: true });
  }
  function closeReader() {
    if (!$('reader').classList.contains('on')) return false;
    $('reader').classList.remove('on');
    ((focus && focus.btns) || []).forEach((b) => { b.mesh.userData.onSwap = null; });
    $('readerPage').textContent = '';
    return true;
  }
  function bindReader() {
    $('rbPrev').addEventListener('click', () => turn(-1));
    $('rbNext').addEventListener('click', () => turn(1));
    $('rbRead').addEventListener('click', () => focus && openReader(focus));
    $('readerClose').addEventListener('click', closeReader);
    $('reader').addEventListener('click', (e) => { if (e.target === $('reader')) closeReader(); });
  }

  SV.enterWorld = function (id, view, color) {
    if (st.busy) return Promise.resolve();
    st.busy = true;
    SV.perfSkip(3);
    const col = color == null ? PAPER : color;
    SV.sfx('whoosh');
    return SV.fade(1, 430, col)
      .then(() => {
        const from = worlds[SV.current];
        from.group.visible = false;
        if (from.onLeave) from.onLeave();
        if (!worlds[id]) SV.makeWorld(id);
        const w = worlds[id];
        w.group.visible = true;
        scene.background = w.bg;
        SV.current = id;
        setView(view || w.spawn);
        if (w.onEnter) w.onEnter();
        setFocus(null);
        markNav();
        if (SV.quest) SV.quest.visit(id);
        if (SV.mode === 'screen') SV.tween(1.25, (k) => { SV.setFovMul(1.32 - 0.32 * k); SV.look.rush = 0.5 * (1 - k); });
        return SV.fade(0, 650, col);
      })
      .then(() => { st.busy = false; });
  };

  SV.gotoStop = function (s) {
    if (SV.mode === 'ar') return;
    navActive = s.id;
    if (s.onGo) s.onGo();
    setFocus(null);
    if (s.world !== SV.current) SV.enterWorld(s.world, s.view).then(markNav);
    else if (s.item) SV.focusPanel(s.item);
    else if (s.view) SV.goto(s.view);
    markNav();
    if (s.say) SV.say(s.say, 4200);
  };

  // ---------- 點選 ----------
  const ray = new T.Raycaster();
  ray.far = 40;
  function deepVisible(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
  function pick() {
    const list = (SV.mode === 'ar' ? SV.ar.pick : worlds[SV.current].pick).concat(SV.xrPick || []);
    const hits = ray.intersectObjects(list, true);
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      if (!deepVisible(h.object)) continue;
      let o = h.object;
      while (o) {
        if (o.userData.hot) return { type: 'hot', hot: o.userData.hot, obj: o, point: h.point, dist: h.distance };
        o = o.parent;
      }
      if (h.object.userData.floor) return { type: 'floor', point: h.point, dist: h.distance };
      return { type: 'block', point: h.point, dist: h.distance };
    }
    return null;
  }
  function act(hit) {
    if (!hit || st.busy) return;
    if (hit.type === 'hot') { SV.sfx('select'); hit.hot.onSelect(hit); }
    else if (hit.type === 'floor' && SV.mode !== 'ar') {
      const w = worlds[SV.current], p = { x: hit.point.x, z: hit.point.z };
      SV.headPos(_v);
      if (!w.clamp(p, _v)) return SV.say('這裡有桌椅，請點空的地板');
      SV.sfx('tap');
      SV.ripple(hit.point);
      SV.goto({ x: p.x, z: p.z });
    }
  }

  let hoverHot = null;
  function setHover(hot) {
    if (hot === hoverHot) return;
    if (hoverHot && hoverHot.onHover) hoverHot.onHover(false);
    if (hoverHot) SV.fxHover(hoverHot, false);
    hoverHot = hot;
    if (hot && hot.onHover) hot.onHover(true);
    if (hot) SV.fxHover(hot, true);
  }

  function showReticle(hit) {
    if (hit && hit.type === 'floor' && SV.mode !== 'ar') {
      reticle.visible = true;
      reticle.position.set(hit.point.x, hit.point.y + 0.012, hit.point.z);
    } else reticle.visible = false;
  }

  // 頭盔裡的提示牌（螢幕模式用 DOM 字幕比較清楚）
  let tipText = '';
  function showTip3D(hit) {
    const text = hit && hit.type === 'hot' ? hit.hot.label : '';
    if (!text) { tipMesh.visible = false; tipText = ''; return; }
    if (text !== tipText) {
      tipText = text;
      const c = SV.canvas(1024, 128), x = c.getContext('2d');
      x.font = SV.font(54, 700);
      const w = Math.min(1000, x.measureText(text).width + 90);
      SV.roundRect(x, (1024 - w) / 2, 8, w, 112, 56);
      x.fillStyle = 'rgba(14,11,8,0.9)'; x.fill();
      x.strokeStyle = '#E8C56B'; x.lineWidth = 4; x.stroke();
      x.fillStyle = '#F5F1EA'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(text, 512, 66, 920);
      if (tipMesh.material.map) tipMesh.material.map.dispose();
      tipMesh.material.map = SV.tex(c);
      tipMesh.material.needsUpdate = true;
    }
    SV.headPos(_v);
    tipMesh.position.copy(hit.point).lerp(_v, 0.12);
    tipMesh.position.y += 0.1 + hit.dist * 0.035;
    const s = Math.max(0.5, hit.dist * 0.42);
    tipMesh.scale.set(s, s, s);
    tipMesh.lookAt(_v);
    tipMesh.visible = true;
  }

  // ---------- 螢幕輸入 ----------
  const keys = {};
  function bindScreenInput(el) {
    const pts = new Map();
    let lastMove = 0, moved = 0, downAt = 0, pinch0 = 0, zoom0 = 1, lastHover = 0;
    const ndc = new T.Vector2();
    const castAt = (ev) => {
      const r = el.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return pick();
    };
    el.addEventListener('pointerdown', (ev) => {
      if (SV.mode !== 'screen') return;
      el.setPointerCapture(ev.pointerId);
      st.held = true;
      pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      st.vy = st.vp = 0;
      if (pts.size === 1) { moved = 0; downAt = performance.now(); }
      if (pts.size === 2) {
        const a = [...pts.values()];
        pinch0 = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        zoom0 = st.zoom;
        moved = 99;
      }
    });
    el.addEventListener('pointermove', (ev) => {
      if (SV.mode !== 'screen') return;
      const p = pts.get(ev.pointerId);
      if (!p) {
        if (ev.pointerType === 'mouse' && performance.now() - lastHover > 60) {
          lastHover = performance.now();
          const hit = castAt(ev);
          el.style.cursor = hit && hit.type === 'hot' ? 'pointer' : hit && hit.type === 'floor' ? 'crosshair' : 'grab';
          showReticle(hit);
          setHover(hit && hit.type === 'hot' ? hit.hot : null);
          $('tip').textContent = hit && hit.type === 'hot' ? hit.hot.label : '';
          $('tip').classList.toggle('on', !!(hit && hit.type === 'hot'));
        }
        return;
      }
      const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
      p.x = ev.clientX; p.y = ev.clientY;
      if (pts.size === 2) {
        const a = [...pts.values()];
        const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        if (pinch0 > 0) setZoom(zoom0 * (d / pinch0));
        return;
      }
      moved += Math.abs(dx) + Math.abs(dy);
      if (st.busy) return;
      const sens = ((camera.fov * Math.PI) / 180 / el.clientHeight) * 1.15;
      st.yaw += dx * sens;
      st.pitch = Math.max(-1.25, Math.min(1.25, st.pitch + dy * sens));
      const now = performance.now(), gap = Math.max(4, now - lastMove) / 1000; // 記住手勢速度，放開後順勢滑一小段再停
      lastMove = now;
      const mix = gap > 0.12 ? 1 : 0.45;
      st.vy += ((dx * sens) / Math.max(gap, 0.012) - st.vy) * mix;
      st.vp += ((dy * sens) / Math.max(gap, 0.012) - st.vp) * mix;
    });
    const up = (ev) => {
      if (!pts.has(ev.pointerId)) return;
      pts.delete(ev.pointerId);
      if (pts.size || SV.calm || performance.now() - lastMove > 70) st.vy = st.vp = 0;
      st.held = pts.size > 0;
      if (SV.mode !== 'screen') return;
      if (pts.size === 0 && moved < 9 && performance.now() - downAt < 600 && ev.type === 'pointerup') act(castAt(ev));
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (ev) => { ev.preventDefault(); setZoom(st.zoom * (ev.deltaY < 0 ? 1.1 : 1 / 1.1)); }, { passive: false });
    // iOS：擋掉系統的整頁縮放與捲動
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((n) => document.addEventListener(n, (e) => e.preventDefault(), { passive: false }));
    el.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if ($('reader').classList.contains('on')) { if (e.code === 'Escape') closeReader(); return; }
      keys[e.code] = true;
      if (e.code === 'Escape') { $('help').classList.remove('on'); if (SV.closeCard) SV.closeCard(); }
      if (/^Arrow|Space/.test(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });
    window.addEventListener('blur', () => { Object.keys(keys).forEach((k) => (keys[k] = false)); });
  }
  function setZoom(z) {
    st.zoom = Math.max(1, Math.min(3, z));
    camera.fov = (st.baseFov / st.zoom) * st.fovMul;
    camera.updateProjectionMatrix();
  }
  SV.setFovMul = function (m) { // 轉場時短暫拉寬視角，做出衝入的速度感
    st.fovMul = m;
    camera.fov = Math.min(140, (st.baseFov / st.zoom) * m);
    camera.updateProjectionMatrix();
  };
  function tryMove(dx, dz) {
    const w = worlds[SV.current];
    SV.headPos(_v);
    const from = { x: _v.x, z: _v.z };
    const tries = [{ x: from.x + dx, z: from.z + dz }, { x: from.x + dx, z: from.z }, { x: from.x, z: from.z + dz }];
    for (const p of tries) {
      if (w.clamp(p, from)) {
        rig.position.x += p.x - from.x;
        rig.position.z += p.z - from.z;
        return;
      }
    }
  }
  // 腳步與走路起伏：依實際走過的距離，每 0.72 公尺一步（點地板走過去、鍵盤、搖桿都一樣）
  const walked = new T.Vector3(1e9, 0, 0);
  let stride = 0, gait = 0;
  function walkFeel(dt) {
    SV.headPos(_v);
    const d = Math.hypot(_v.x - walked.x, _v.z - walked.z);
    walked.copy(_v);
    if (d > 0.6 || st.busy || SV.introOn || SV.mode === 'ar') { gait *= 0.9; return; } // 瞬間移動不算走路
    gait += (Math.min(1, d / Math.max(dt, 0.001) / 1.4) - gait) * Math.min(1, dt * 7);
    stride += d;
    if (stride > 0.72) { stride = 0; SV.sfx('step'); }
  }
  const vel = { x: 0, z: 0 };
  function keyboardMove(dt) {
    if (SV.mode !== 'screen' || st.busy || moveTw || SV.introOn) { vel.x = vel.z = 0; return; }
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const turn = (keys.KeyQ || keys.ArrowLeft ? 1 : 0) - (keys.KeyE || keys.ArrowRight ? 1 : 0);
    if (turn) st.yaw += turn * dt * 1.6;
    const sp = keys.ShiftLeft || keys.ShiftRight ? 4 : 2.1, ln = Math.hypot(f, s) || 1;
    const sin = Math.sin(st.yaw), cos = Math.cos(st.yaw), a = Math.min(1, dt * (f || s ? 7 : 10)); // 起步與停下都有一點緩衝
    vel.x += (((-sin * f + cos * s) / ln) * sp - vel.x) * a;
    vel.z += (((-cos * f - sin * s) / ln) * sp - vel.z) * a;
    if (Math.hypot(vel.x, vel.z) > 0.02) tryMove(vel.x * dt, vel.z * dt);
  }

  // ---------- VR／AR ----------
  const ctrls = [];
  let snapLatch = false;
  function setupXR() {
    for (let i = 0; i < 2; i++) {
      const c = renderer.xr.getController(i);
      const geo = new T.BufferGeometry().setFromPoints([new T.Vector3(0, 0, 0), new T.Vector3(0, 0, -1)]);
      const line = new T.Line(geo, new T.LineBasicMaterial({ color: 0xe8c56b, transparent: true, opacity: 0.85, toneMapped: false }));
      line.scale.z = 4;
      line.visible = false;
      c.add(line);
      const nub = new T.Mesh(new T.SphereGeometry(0.012, 10, 8), new T.MeshBasicMaterial({ color: 0xf5f1ea, toneMapped: false }));
      nub.visible = false;
      c.add(nub);
      c.userData.line = line;
      c.userData.nub = nub;
      c.addEventListener('connected', (e) => {
        c.userData.src = e.data;
        const tracked = e.data.targetRayMode === 'tracked-pointer';
        line.visible = nub.visible = tracked;
      });
      c.addEventListener('disconnected', () => { c.userData.src = null; line.visible = nub.visible = false; });
      c.addEventListener('select', () => {
        castFrom(c);
        act(pick());
      });
      rig.add(c);
      ctrls.push(c);
    }
    renderer.xr.addEventListener('sessionstart', () => {
      closeReader();
      setFocus(null);
      document.body.classList.add('xr');
      rig.position.y = st.xrFloor ? 0 : EYE;
      $('tip').classList.remove('on');
      if (SV.mode === 'ar') {
        worlds[SV.current].group.visible = false;
        scene.background = null;
        rig.position.set(0, st.xrFloor ? 0 : EYE, 0);
        rig.rotation.y = 0;
        SV.ar.begin();
      }
    });
    renderer.xr.addEventListener('sessionend', () => {
      document.body.classList.remove('xr', 'ar');
      fadeMesh.material.uniforms.vig.value = 0;
      if (SV.mode === 'ar') {
        SV.ar.end();
        const w = worlds[SV.current];
        w.group.visible = true;
        scene.background = w.bg;
        SV.mode = 'screen';
        setView(w.spawn);
      } else {
        SV.headPos(_v);
        const yaw = SV.headYaw();
        SV.mode = 'screen';
        rig.position.set(_v.x, 0, _v.z);
        st.yaw = yaw;
        st.pitch = 0;
      }
      rig.position.y = 0;
      camera.position.set(0, EYE, 0);
      reticle.visible = tipMesh.visible = false;
      onResize();
    });
  }
  function castFrom(c) {
    c.updateMatrixWorld(true);
    _v.setFromMatrixPosition(c.matrixWorld);
    _v2.set(0, 0, -1).transformDirection(c.matrixWorld);
    ray.set(_v, _v2);
  }
  async function startXR(kind) {
    if (!navigator.xr || renderer.xr.isPresenting) return;
    try {
      const init = kind === 'ar'
        ? { optionalFeatures: ['local-floor', 'dom-overlay'], domOverlay: { root: $('arui') } }
        : { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] };
      const session = await navigator.xr.requestSession(kind === 'ar' ? 'immersive-ar' : 'immersive-vr', init);
      st.xrFloor = true;
      try { await session.requestReferenceSpace('local-floor'); } catch (e) { st.xrFloor = false; }
      renderer.xr.setReferenceSpaceType(st.xrFloor ? 'local-floor' : 'local');
      SV.mode = kind;
      if (kind === 'ar') document.body.classList.add('ar');
      $('intro').classList.add('off');
      if (SV.introOn) { SV.introOn = false; if (kind === 'vr') setView(SV.room.spawn); rig.rotation.y = st.yaw; }
      st.yaw = rig.rotation.y;
      await renderer.xr.setSession(session);
    } catch (e) {
      console.warn(e);
      SV.mode = 'screen';
      document.body.classList.remove('ar');
      SV.say('這個裝置或瀏覽器無法啟動' + (kind === 'ar' ? ' AR' : ' VR') + '，可改用一般瀏覽');
    }
  }
  function xrFrame(dt) {
    let best = null;
    ctrls.forEach((c) => {
      const src = c.userData.src;
      if (!src || src.targetRayMode !== 'tracked-pointer') return;
      castFrom(c);
      const hit = pick();
      c.userData.line.scale.z = hit ? hit.dist : 4;
      c.userData.nub.position.z = hit ? -hit.dist : -4;
      if (hit && (!best || (hit.type === 'hot' && best.type !== 'hot'))) best = hit;
    });
    showReticle(best);
    showTip3D(best);
    setHover(best && best.type === 'hot' ? best.hot : null);
    if (SV.mode !== 'vr' || st.busy) return;
    // 搖桿：左手移動、右手每次轉 30 度
    const session = renderer.xr.getSession();
    if (!session) return;
    let mx = 0, mz = 0, turn = 0;
    const vg = fadeMesh.material.uniforms.vig;
    for (const src of session.inputSources) {
      const gp = src.gamepad;
      if (!gp || gp.axes.length < 2) continue;
      const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0];
      const ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1];
      if (src.handedness === 'right') turn = ax;
      else { mx = ax; mz = ay; }
    }
    const moving = Math.abs(mx) > 0.2 || Math.abs(mz) > 0.2;
    vg.value += ((moving ? 0.85 : 0) - vg.value) * Math.min(1, dt * 6);
    fadeMesh.visible = vg.value > 0.01;
    if (moving) {
      const yaw = SV.headYaw(), sin = Math.sin(yaw), cos = Math.cos(yaw), sp = 1.7 * dt;
      tryMove((sin * mz + cos * mx) * sp, (cos * mz - sin * mx) * sp);
    }
    if (Math.abs(turn) > 0.7 && !snapLatch) {
      snapLatch = true;
      SV.headPos(_v);
      placeHeadXR(_v.x, _v.z, SV.headYaw() - Math.sign(turn) * (Math.PI / 6));
    } else if (Math.abs(turn) < 0.3) snapLatch = false;
  }

  // ---------- 介面 ----------
  let navActive = 'entry';
  // 建議路線：先說明與地圖，再看事件（依年代），最後才是遊戲與留言。站點列的號碼就是這個順序
  const ROUTE = ['entry', 'intro', 'valley', 'board', 'wall', 'cepo', 'truku', 'cikasuan', 'dafen', 'ai', 'game', 'exit', 'refs'];
  SV.markNext = function () { // 還沒去過的第一站輕輕發亮，提示下一步
    const s = SV.quest && SV.stops.find((q) => !SV.quest.seen.has(q.id));
    document.querySelectorAll('#nav .chip').forEach((b) => b.classList.toggle('next', !!s && b.dataset.id === s.id));
  };
  function buildNav() {
    const nav = $('nav');
    SV.stops.sort((a, b) => ROUTE.indexOf(a.id) - ROUTE.indexOf(b.id));
    SV.stops.forEach((s, i) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.dataset.id = s.id;
      b.dataset.n = i + 1;
      b.textContent = s.label;
      if (s.color) b.style.setProperty('--c', s.color);
      b.addEventListener('click', () => SV.gotoStop(s));
      nav.appendChild(b);
    });
    markNav();
  }
  function markNav() {
    document.querySelectorAll('#nav .chip').forEach((b) => {
      const on = b.dataset.id === navActive || (SV.current !== 'room' && b.dataset.id === SV.current);
      b.classList.toggle('on', on);
      if (on && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    });
    $('where').textContent = worlds[SV.current] && worlds[SV.current].title ? worlds[SV.current].title : '';
    document.body.classList.toggle('paper', SV.current !== 'room');
  }
  function onResize() {
    if (renderer.xr.isPresenting) return;
    SV.perfSkip(1.5);
    const el = $('stage'), w = el.clientWidth, h = el.clientHeight;
    SV.postSize(w, h);
    camera.aspect = w / h;
    st.baseFov = w / h < 0.8 ? 86 : w / h < 1.2 ? 76 : 66;
    camera.fov = (st.baseFov / st.zoom) * st.fovMul;
    camera.updateProjectionMatrix();
  }

  function introView(t) {
    const a = SV.calm ? 0 : t * 0.045, z = SV.DIM.centerZ;
    return { x: 2.5 + Math.cos(a) * 0.7, z: z + Math.sin(a) * 1.5, yaw: Math.PI / 2 + Math.sin(a) * 0.36, pitch: -0.13 };
  }

  // ---------- 啟動 ----------
  async function boot() {
    const fontReady = document.fonts && document.fonts.load
      ? Promise.all([document.fonts.load('700 30px "SV Serif"', '縱谷無言'), document.fonts.load('900 30px "SV Serif"', '縱谷無言')])
      : Promise.resolve();
    await Promise.race([fontReady, new Promise((r) => setTimeout(r, 3500))]).catch(() => {});
    SV.imgs = await SV.loadImages(D.img);
    SV.setStance(D.stance);

    SV.resize = onResize;
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.xr.enabled = true;
    SV.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    SV.renderer = renderer;
    $('stage').appendChild(renderer.domElement);

    scene = SV.scene = new T.Scene();
    const pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.5;
    scene.fog = new T.FogExp2(0x0a1018, 0); // 密度由歷史層控制（戰場迷霧）
    pm.dispose();

    camera = SV.camera = new T.PerspectiveCamera(66, 1, 0.05, 90);
    camera.rotation.order = 'YXZ';
    camera.position.set(0, EYE, 0);
    rig = SV.rig = new T.Group();
    rig.add(camera);
    scene.add(rig);

    SV.postInit();
    fadeMesh = SV.inkVeil();
    camera.add(fadeMesh);

    reticle = new T.Mesh(new T.RingGeometry(0.15, 0.2, 40), new T.MeshBasicMaterial({ color: 0xe8c56b, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
    reticle.rotation.x = -Math.PI / 2;
    reticle.visible = false;
    scene.add(reticle);
    tipMesh = new T.Mesh(new T.PlaneGeometry(1, 0.125), new T.MeshBasicMaterial({ transparent: true, depthTest: false, toneMapped: false }));
    tipMesh.renderOrder = 9000;
    tipMesh.visible = false;
    scene.add(tipMesh);
    SV.noMirror.push(fadeMesh, reticle, tipMesh);

    const room = SV.buildRoom();
    room.bg = new T.Color(0x4a6078); // 峽谷環景上緣外的天色
    room.title = '403 教室・敘原基地';
    worlds.room = room;
    scene.add(room.group);
    scene.background = room.bg;
    SV.buildExhibits();
    SV.introOn = true; // 開場：卡片後面的鏡頭在暗下來的縱谷地圖旁緩緩移動
    setView(introView(0));

    bindScreenInput(renderer.domElement);
    bindReader();
    setupXR();
    SV.ctrls = ctrls;
    if (SV.xruiInit) SV.xruiInit();
    onResize();
    if (SV.buildGame) SV.buildGame();
    buildNav();
    SV.fxInit();
    SV.quest.visit('entry');
    window.addEventListener('resize', onResize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);

    // 按鈕
    $('start').addEventListener('click', () => {
      if (!SV.introOn) return $('intro').classList.add('off');
      $('intro').classList.add('off');
      st.busy = true;
      SV.sfx('whoosh');
      SV.fade(1, 520, 0x0e0b08).then(() => {
        SV.introOn = false;
        const s = room.spawn;
        setView(s);
        rig.position.x = s.x + 0.1; rig.position.z = s.z + 0.35;
        SV.tween(2.4, (k) => { rig.position.x = s.x + 0.1 * (1 - k); rig.position.z = s.z + 0.35 * (1 - k); }); // 推門走進來的一步
        return SV.fade(0, 750);
      }).then(() => { st.busy = false; });
    });
    $('btnHelp').addEventListener('click', () => $('help').classList.toggle('on'));
    $('help').addEventListener('click', () => $('help').classList.remove('on'));
    $('btnFS').addEventListener('click', () => {
      const d = document, el = d.documentElement;
      if (d.fullscreenElement) d.exitFullscreen();
      else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    });
    if (!document.documentElement.requestFullscreen) $('btnFS').style.display = 'none';
    $('arExit').addEventListener('click', () => { const s = renderer.xr.getSession(); if (s) s.end(); });
    const xrBtn = (kind, ids) => {
      if (!navigator.xr || !navigator.xr.isSessionSupported) return;
      navigator.xr.isSessionSupported(kind === 'ar' ? 'immersive-ar' : 'immersive-vr').then((ok) => {
        if (!ok) return;
        ids.forEach((id) => { $(id).hidden = false; $(id).addEventListener('click', () => startXR(kind)); });
        $('xrnote').hidden = true;
      }).catch(() => {});
    };
    xrBtn('vr', ['btnVR', 'introVR']);
    xrBtn('ar', ['btnAR', 'introAR']);

    let last = performance.now();
    renderer.setAnimationLoop((now) => {
      const raw = (now - last) / 1000, dt = Math.min(0.05, raw);
      SV.perfTick(raw);
      last = now;
      for (let i = tweens.length - 1; i >= 0; i--) {
        const tw = tweens[i];
        tw.t += dt;
        const k = Math.min(1, tw.t / tw.dur);
        tw.step(ease(k), k);
        if (k >= 1) { tweens.splice(i, 1); if (tw.done) tw.done(); }
      }
      if (SV.mode === 'screen') {
        keyboardMove(dt);
        if (SV.introOn && !st.busy) { const v = introView(now / 1000); rig.position.set(v.x, 0, v.z); st.yaw = v.yaw; st.pitch = v.pitch; }
        if (!st.held && !st.busy && !moveTw && (st.vy || st.vp)) {
          const cap = (v) => Math.max(-2.4, Math.min(2.4, v)), d = Math.exp(-dt * 5.5);
          st.yaw += cap(st.vy) * dt;
          st.pitch = Math.max(-1.25, Math.min(1.25, st.pitch + cap(st.vp) * dt));
          st.vy *= d; st.vp *= d;
          if (Math.abs(st.vy) + Math.abs(st.vp) < 0.01) st.vy = st.vp = 0;
        }
        if (focus && !moveTw && Math.hypot(rig.position.x - focus.sx, rig.position.z - focus.sz) > 0.6) setFocus(null); // 走開了就收起閱讀列
        walkFeel(dt);
        const s = now / 1000, live = SV.calm ? 0 : 1; // 站著時有極輕的呼吸起伏，走路時隨步伐上下
        rig.rotation.y = st.yaw;
        camera.position.y = EYE + live * (Math.sin(s * 1.15) * 0.0035 + Math.abs(Math.sin((stride / 0.72) * Math.PI)) * gait * 0.02);
        camera.rotation.set(st.pitch + live * Math.sin(s * 0.7) * 0.0007, 0, 0);
      } else { xrFrame(dt); if (SV.mode === 'vr') walkFeel(dt); }
      SV.clock.value += dt;
      const t = now / 1000;
      for (let i = 0; i < updaters.length; i++) updaters[i](dt, t);
      if (!moveTw && !tweens.length) SV.look.rush = 0;
      SV.postRender(dt);
    });

    renderer.shadowMap.needsUpdate = true;
    document.body.classList.add('ready');
    SV.fade(0, 900);
  }

  window.addEventListener('DOMContentLoaded', () => {
    boot().catch((e) => {
      console.error(e);
      $('loadmsg').textContent = '載入失敗：' + (e && e.message ? e.message : e) + '。這個裝置可能不支援 WebGL。';
    });
  });
})();
