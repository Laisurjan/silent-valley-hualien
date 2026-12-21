/* 縱谷無言・虛實展間 — 頭盔專用介面（只在 VR／AR 工作階段中出現；電腦、手機的一般瀏覽完全不受影響）
 * 1. 立體選單：站點、音量、離開。按握把鍵，或點跟在視野左下的「選單」鈕叫出（手勢捏合也可以）。
 * 2. AR 的模式切換做成立體按鈕（頭盔瀏覽器看不到網頁疊層）。
 * 3. 頭盔效能：注視點渲染、霧與光點減量。
 * 4. 「在這間教室裡看」：在 403 教室現場，把歷史層以一比一疊在真實教室上。不做量測定位——
 *    請使用者背對入口門、面向窗戶站好再啟動；不準的話可用搖桿微調。
 * 以 Meta Quest 3 的瀏覽器為對象撰寫，尚未實機測試。
 */
(function () {
  'use strict';
  const SV = window.SV, T = window.THREE, PI = Math.PI;
  const mat = (o) => new T.MeshBasicMaterial(Object.assign({ toneMapped: false, fog: false, transparent: true, depthTest: false }, o));
  SV.xrPick = [];
  let menu = null, fab = null, hidden = [];

  function label(text, w, h, o) {
    o = o || {};
    const c = SV.canvas(Math.round(w * 1500), Math.round(h * 1500)), x = c.getContext('2d');
    if (o.bg !== null) {
      SV.roundRect(x, 4, 4, c.width - 8, c.height - 8, Math.min(c.height / 2, 46));
      x.fillStyle = o.bg || 'rgba(34,28,22,0.96)'; x.fill();
      x.lineWidth = 4; x.strokeStyle = o.edge || 'rgba(232,197,107,0.7)'; x.stroke();
    }
    x.fillStyle = o.fg || '#F5F1EA';
    x.font = SV.font(o.px || c.height * 0.42, 900);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, c.width / 2, c.height / 2 + c.height * 0.03, c.width - 40);
    const m = new T.Mesh(new T.PlaneGeometry(w, h), mat({ map: SV.tex(c) }));
    m.renderOrder = 9500;
    return m;
  }
  function button(parent, text, x, y, w, onSelect, o) {
    const b = label(text, w, 0.078, o);
    b.position.set(x, y, 0.004);
    SV.hot(b, text, () => onSelect());
    b.userData.hot.grow = b;
    parent.add(b);
    return b;
  }

  function closeMenu() {
    if (!menu) return;
    SV.scene.remove(menu);
    SV.xrPick = SV.xrPick.filter((o) => o !== menu);
    SV.disposeTree(menu);
    menu = null;
  }
  function openMenu() {
    closeMenu();
    const g = (menu = new T.Group()), ar = SV.mode === 'ar', rows = [];
    const GOLD = { bg: '#E8C56B', fg: '#1a1408', edge: '#E8C56B' };
    let y = 0;
    const title = (t) => { const m = label(t, 0.98, 0.06, { bg: null, fg: '#E8C56B', px: 50 }); m.position.set(0, y, 0.004); g.add(m); y -= 0.075; };
    title(ar ? '縱谷無言・擴增實境' : '縱谷無言・要去哪裡');
    if (!ar) {
      SV.stops.forEach((s, i) => {
        const col = i % 3;
        button(g, s.label, -0.33 + col * 0.33, y, 0.315, () => { closeMenu(); SV.gotoStop(s); }, SV.quest && SV.quest.seen.has(s.id) ? { edge: 'rgba(232,197,107,0.25)' } : null);
        if (col === 2 || i === SV.stops.length - 1) y -= 0.09;
      });
    } else {
      const mode = SV.arMode ? SV.arMode() : 'map';
      [['map', '縱谷地圖（桌面大小）'], ['game', '總督的算盤（眼前）'], ['room', '在這間教室裡看（一比一）']].forEach(([k, t]) => {
        button(g, t, 0, y, 0.98, () => { SV.arAdjust = false; SV.arSwitch(k); openMenu(); }, mode === k ? GOLD : null);
        y -= 0.09;
      });
      if (mode === 'room') {
        button(g, SV.arAdjust ? '對位微調：開（左搖桿平移、右搖桿旋轉）' : '對位微調：關', 0, y, 0.98, () => { SV.arAdjust = !SV.arAdjust; openMenu(); }, SV.arAdjust ? GOLD : null);
        y -= 0.09;
        button(g, '重新對位（背對入口門、面向窗戶後按這裡）', 0, y, 0.98, () => { SV.arRoomAlign(); closeMenu(); });
        y -= 0.09;
      } else {
        const tip = label('「在這間教室裡看」請先背對入口門、面向窗戶站好再按', 0.98, 0.05, { bg: null, fg: '#A89C88', px: 34 });
        tip.position.set(0, y + 0.01, 0.004); g.add(tip); y -= 0.065;
      }
    }
    y -= 0.02;
    [['music', '音樂'], ['sfx', '音效與環境音']].forEach(([k, t]) => {
      const v = Math.round(SV.vol[k] * 100);
      const l = label(`${t}　${v}`, 0.5, 0.078, { bg: null, px: 50 }); l.position.set(-0.24, y, 0.004); g.add(l);
      button(g, '小聲', 0.17, y, 0.2, () => { SV.setVol(k, SV.vol[k] - 0.1); openMenu(); });
      button(g, '大聲', 0.39, y, 0.2, () => { SV.setVol(k, SV.vol[k] + 0.1); openMenu(); });
      y -= 0.09;
    });
    y -= 0.02;
    button(g, '關閉選單', -0.25, y, 0.48, closeMenu);
    button(g, ar ? '結束 AR' : '離開 VR', 0.25, y, 0.48, () => { closeMenu(); const s = SV.renderer.xr.getSession(); if (s) s.end(); }, { bg: '#8B2E2A', edge: '#8B2E2A' });
    y -= 0.06;
    const h = -y + 0.07, bg = new T.Mesh(new T.PlaneGeometry(1.1, h), mat({ color: 0x0e0b08, opacity: 0.9 }));
    bg.position.set(0, -h / 2 + 0.06, 0);
    bg.renderOrder = 9400;
    g.add(bg);
    // 放在眼前 1.1 公尺，面向使用者
    const head = SV.headPos(), yaw = SV.headYaw();
    g.position.set(head.x - Math.sin(yaw) * 1.1, head.y + h / 2 - 0.12, head.z - Math.cos(yaw) * 1.1);
    g.rotation.y = yaw;
    SV.scene.add(g);
    SV.xrPick.push(g);
  }
  SV.toggleXRMenu = () => (menu ? closeMenu() : openMenu());

  // ---------- 一比一 AR：只留歷史層，藏起教室的牆、地板、天花板與桌椅 ----------
  SV.arRoomAlign = function () { // 使用者此刻背對入口門、面向北窗
    SV.rig.rotation.y = 0;
    SV.placeHead(SV.DIM.doorX, SV.DIM.hz - 0.35, 0);
  };
  SV.arRoom = function (on) {
    const room = SV.room, g = room.group;
    if (on) {
      hidden = g.children.slice(0, room.structCount).filter((c) => !c.isLight && c.visible);
      hidden.forEach((c) => { c.visible = false; });
      g.visible = true;
      SV.arRoomAlign();
    } else {
      hidden.forEach((c) => { c.visible = true; });
      hidden = [];
      g.visible = false;
      SV.arAdjust = false;
      SV.rig.position.x = 0; SV.rig.position.z = 0; SV.rig.rotation.y = 0;
    }
  };

  SV.xruiInit = function () {
    SV.ctrls.forEach((c) => c.addEventListener('squeeze', SV.toggleXRMenu));
    fab = label('選單', 0.2, 0.075, { px: 62 });
    SV.hot(fab, '選單（也可以按握把鍵）', SV.toggleXRMenu);
    fab.visible = false;
    SV.scene.add(fab);
    SV.xrPick.push(fab);

    const r = SV.renderer.xr;
    r.addEventListener('sessionstart', () => {
      try { r.setFoveation(1); } catch (e) { /* 舊版瀏覽器沒有這個設定 */ }
      SV.lite = true; // 霧、薄霧、光點減量
      SV.scene.traverse((o) => { if (o.isPoints) o.geometry.setDrawRange(0, Math.floor(o.geometry.attributes.position.count * 0.4)); });
      fab.visible = true;
      fabAt = -9;
    });
    r.addEventListener('sessionend', () => {
      closeMenu();
      SV.lite = false;
      SV.arAdjust = false;
      SV.scene.traverse((o) => { if (o.isPoints) o.geometry.setDrawRange(0, Infinity); });
      fab.visible = false;
    });

    let fabAt = 0;
    const head = new T.Vector3(), to = new T.Vector3(), fwd = new T.Vector3();
    SV.onUpdate((dt, t) => {
      if (SV.mode === 'screen') return;
      // 「選單」鈕跟在視野左下方；離開視野太遠才重新就位，避免一直晃
      SV.headPos(head);
      SV.camera.getWorldDirection(fwd);
      to.copy(fab.position).sub(head);
      const dist = to.length(), off = dist > 0.01 ? to.normalize().angleTo(fwd) : 9;
      if (t - fabAt > 0.6 && (off > 0.95 || dist > 1.4 || dist < 0.5)) {
        fabAt = t;
        const yaw = SV.headYaw();
        fab.position.set(head.x - Math.sin(yaw) * 0.85 - Math.cos(yaw) * 0.42, head.y - 0.42, head.z - Math.cos(yaw) * 0.85 + Math.sin(yaw) * 0.42);
        fab.lookAt(head);
      }
      // 一比一 AR 的對位微調
      if (SV.mode === 'ar' && SV.arAdjust) {
        const s = r.getSession();
        if (!s) return;
        for (const src of s.inputSources) {
          const gp = src.gamepad;
          if (!gp || gp.axes.length < 2) continue;
          const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0], ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1];
          if (src.handedness === 'right') {
            if (Math.abs(ax) > 0.25) SV.placeHead(head.x, head.z, SV.headYaw() + ax * 0.35 * dt);
          } else if (Math.abs(ax) > 0.25 || Math.abs(ay) > 0.25) {
            const yaw = SV.headYaw(), sn = Math.sin(yaw), cs = Math.cos(yaw);
            SV.rig.position.x += (sn * ay + cs * ax) * 0.35 * dt;
            SV.rig.position.z += (cs * ay - sn * ax) * 0.35 * dt;
          }
        }
      }
    });
  };
})();
