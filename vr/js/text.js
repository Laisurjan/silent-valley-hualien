/* 縱谷無言・虛實展間 — 文字排版與面板工具
 * 3D 場景裡所有文字都畫在 canvas 上再當貼圖，這樣電腦、觸控、VR、AR 走同一套。
 */
(function () {
  'use strict';
  const SV = (window.SV = window.SV || {});
  const T = window.THREE;

  SV.SERIF = '"SV Serif","Noto Serif TC","Songti TC","Source Han Serif TC","Noto Serif CJK TC","PMingLiU",serif';
  SV.font = (px, weight) => `${weight || 700} ${Math.round(px)}px ${SV.SERIF}`;

  SV.THEMES = {
    paper: { bg: 'rgba(250,246,237,0.96)', edge: 'rgba(43,37,32,0.22)', ink: '#221C16', sub: '#4A4038', mute: '#7B6A52', accent: '#8B2E2A', wash: 'rgba(199,62,58,0.14)' },
    dark: { bg: 'rgba(18,15,11,0.93)', edge: 'rgba(217,164,65,0.45)', ink: '#F5F1EA', sub: '#D8D0C0', mute: '#A89C88', accent: '#E8C56B', wash: 'rgba(232,90,82,0.22)' },
    glass: { bg: 'rgba(248,250,249,0.97)', edge: 'rgba(60,70,70,0.25)', ink: '#1E2424', sub: '#3C4646', mute: '#6C7878', accent: '#C73E3A', wash: 'rgba(199,62,58,0.14)' },
    note: { bg: 'rgba(253,249,238,1)', edge: 'rgba(43,37,32,0.18)', ink: '#221C16', sub: '#4A4038', mute: '#7B6A52', accent: '#8B2E2A', wash: 'rgba(199,62,58,0.14)' },
  };

  SV.canvas = function (w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(w));
    c.height = Math.max(2, Math.round(h));
    return c;
  };

  SV.roundRect = function (x, a, b, w, h, r) {
    x.beginPath();
    x.moveTo(a + r, b);
    x.arcTo(a + w, b, a + w, b + h, r);
    x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r);
    x.arcTo(a, b, a + w, b, r);
    x.closePath();
  };

  // ---- 斷行：中文逐字、拉丁字母整詞、立場詞不拆、避頭尾 ----
  const NO_HEAD = '，。、；：？！」』）》〉％…—·・’”';
  const NO_TAIL = '「『（《〈‘“';
  let stanceRe = null;
  SV.setStance = function (terms) {
    stanceRe = new RegExp('(' + terms.join('|') + ')', 'g');
  };

  function tokenize(text, hi) {
    const out = [];
    const push = (s, isHi) => {
      const re = /[A-Za-z0-9][A-Za-z0-9'’.\-:/]*|\s+|[\s\S]/gu;
      if (isHi) return out.push({ t: s, hi: true });
      let m;
      while ((m = re.exec(s))) out.push({ t: m[0], hi: false });
    };
    if (hi && stanceRe) {
      let last = 0;
      text.replace(stanceRe, (m, _g, idx) => {
        if (idx > last) push(text.slice(last, idx), false);
        push(m, true);
        last = idx + m.length;
        return m;
      });
      if (last < text.length) push(text.slice(last), false);
    } else push(text, false);
    return out;
  }

  SV.layout = function (x, text, maxW, hi) {
    const lines = [];
    String(text).split('\n').forEach((para) => {
      let line = [];
      let w = 0;
      tokenize(para, hi).forEach((tk) => {
        const tw = x.measureText(tk.t).width;
        const blank = /^\s+$/.test(tk.t);
        if (w + tw > maxW && line.length && !(tk.t.length === 1 && NO_HEAD.includes(tk.t))) {
          // 行尾不留開引號
          const carry = [];
          while (line.length && NO_TAIL.includes(line[line.length - 1].t)) carry.unshift(line.pop());
          lines.push(line);
          line = carry;
          w = carry.reduce((s, c) => s + x.measureText(c.t).width, 0);
          if (blank) return;
        }
        if (blank && !line.length) return;
        line.push(tk);
        w += tw;
      });
      lines.push(line);
    });
    return lines;
  };

  // ---- 面板：一路往下畫，最後裁成剛好的高度 ----
  // SV.panelZoom > 1：同樣的內容改排成窄欄大字（手機的「放大閱讀」用）
  function Panel(W, theme, accent) {
    const z = SV.panelZoom || 1;
    if (z > 1) W = Math.round(W * 0.73);
    this.W = W;
    this.pad = Math.round(W * 0.075);
    this.c = SV.canvas(W, z > 1 ? 10800 : 4096);
    this.x = this.c.getContext('2d');
    this.x.textBaseline = 'middle';
    this.t = Object.assign({}, SV.THEMES[theme || 'paper']);
    if (accent) this.t.accent = accent;
    this.theme = theme || 'paper';
    this.y = this.pad;
    this.u = (W / 1000) * z; // 以 1000 寬為基準的單位
  }
  SV.Panel = Panel;
  const P = Panel.prototype;
  Object.defineProperty(P, 'inner', { get() { return this.W - this.pad * 2; } });

  P.gap = function (n) { this.y += n * this.u; return this; };

  P.text = function (text, px, o) {
    o = o || {};
    const x = this.x, u = this.u;
    px = px * u;
    const lh = px * (o.lh || 1.62);
    const left = this.pad + (o.indent || 0) * u;
    const maxW = this.inner - (o.indent || 0) * u - (o.right || 0) * u;
    x.font = SV.font(px, o.weight || 700);
    if ('letterSpacing' in x) x.letterSpacing = (o.ls ? o.ls * px : 0) + 'px';
    const lines = SV.layout(x, text, maxW, !!o.hi);
    const y0 = this.y;
    lines.forEach((line) => {
      const lw = line.reduce((s, tk) => s + x.measureText(tk.t).width, 0);
      let cx = o.align === 'center' ? left + (maxW - lw) / 2 : o.align === 'right' ? left + maxW - lw : left;
      const cy = this.y + lh / 2;
      line.forEach((tk) => {
        const tw = x.measureText(tk.t).width;
        if (tk.hi) {
          x.fillStyle = this.t.wash;
          x.fillRect(cx - px * 0.06, cy - px * 0.62, tw + px * 0.12, px * 1.24);
          x.fillStyle = this.t.accent;
          x.fillRect(cx, cy + px * 0.6, tw, Math.max(2, px * 0.07));
          x.fillStyle = o.hiColor || this.t.accent;
        } else x.fillStyle = o.color || this.t.ink;
        x.fillText(tk.t, cx, cy);
        cx += tw;
      });
      if (o.strike && lw > 0) {
        x.fillStyle = o.strikeColor || this.t.accent;
        const sx = o.align === 'center' ? left + (maxW - lw) / 2 : left;
        x.fillRect(sx, cy - Math.max(1, px * 0.035), lw, Math.max(2, px * 0.07));
      }
      this.y += lh;
    });
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    if (o.bar) {
      x.fillStyle = o.bar;
      x.fillRect(this.pad, y0 + px * 0.2, Math.max(3, 6 * u), this.y - y0 - px * 0.4);
    }
    return this;
  };

  P.tag = function (text, color) {
    const x = this.x, u = this.u, px = 25 * u;
    x.fillStyle = color || this.t.accent;
    x.fillRect(this.pad, this.y + px * 0.75, 44 * u, Math.max(2, 3 * u));
    return this.text(text, 25, { color: color || this.t.accent, weight: 700, ls: 0.22, indent: 60, lh: 1.5 });
  };

  P.title = function (text, px, color) {
    return this.text(text, px || 62, { color: color || this.t.ink, weight: 900, lh: 1.34, ls: 0.03 });
  };

  P.rule = function (color) {
    this.x.fillStyle = color || this.t.edge;
    this.x.fillRect(this.pad, this.y + 16 * this.u, this.inner, Math.max(1, 2 * this.u));
    this.y += 34 * this.u;
    return this;
  };

  P.label = function (text, color) {
    return this.text(text, 24, { color: color || this.t.mute, weight: 700, ls: 0.14, lh: 1.7 });
  };

  P.chips = function (list, color) {
    const x = this.x, u = this.u, px = 25 * u;
    x.font = SV.font(px, 700);
    let cx = this.pad, cy = this.y;
    const h = px * 1.9;
    list.forEach((s) => {
      const w = x.measureText(s).width + px * 1.3;
      if (cx + w > this.W - this.pad) { cx = this.pad; cy += h + 12 * u; }
      x.strokeStyle = color || this.t.accent;
      x.lineWidth = Math.max(1.5, 2.5 * u);
      SV.roundRect(x, cx, cy, w, h, h / 2);
      x.stroke();
      x.fillStyle = color || this.t.accent;
      x.fillText(s, cx + px * 0.65, cy + h / 2 + px * 0.04);
      cx += w + 14 * u;
    });
    this.y = cy + h + 10 * u;
    return this;
  };

  // 表決長條：rows = [{label,count,win}]
  P.bars = function (rows, total, o) {
    o = o || {};
    const x = this.x, u = this.u, px = (o.px || 27) * u;
    rows.forEach((r) => {
      const color = r.win ? this.t.accent : this.t.mute;
      this.text(r.label, o.px || 27, { color: r.win ? this.t.ink : this.t.sub, weight: r.win ? 900 : 700, lh: 1.42, right: 110 });
      const bw = this.inner - 110 * u, bh = 16 * u;
      x.fillStyle = this.theme === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.07)';
      SV.roundRect(x, this.pad, this.y + 4 * u, bw, bh, bh / 2); x.fill();
      if (r.count > 0) {
        x.fillStyle = color;
        SV.roundRect(x, this.pad, this.y + 4 * u, Math.max(bh, bw * r.count / total), bh, bh / 2); x.fill();
      }
      x.font = SV.font(px * 1.25, 900);
      x.fillStyle = color;
      x.textAlign = 'right';
      x.fillText(r.count + ' ' + (o.unit || '票'), this.W - this.pad, this.y + 4 * u + bh / 2);
      x.textAlign = 'left';
      this.y += bh + 26 * u;
    });
    return this;
  };

  P.image = function (img, h, o) {
    o = o || {};
    const x = this.x, w = this.inner, hh = h * this.u;
    const ar = img.width / img.height, tr = w / hh;
    let sw = img.width, sh = img.height, sx = 0, sy = 0;
    if (ar > tr) { sw = img.height * tr; sx = (img.width - sw) / 2; } else { sh = img.width / tr; sy = (img.height - sh) * (o.focusY == null ? 0.5 : o.focusY); }
    x.save();
    SV.roundRect(x, this.pad, this.y, w, hh, 10 * this.u);
    x.clip();
    x.drawImage(img, sx, sy, sw, sh, this.pad, this.y, w, hh);
    x.restore();
    this.y += hh + 26 * this.u;
    return this;
  };

  P.finish = function (o) {
    o = o || {};
    const H = Math.round(this.y + this.pad * (o.tail == null ? 0.8 : o.tail));
    const out = SV.canvas(this.W, o.minH ? Math.max(H, o.minH) : H);
    const x = out.getContext('2d');
    const r = o.radius == null ? this.W * 0.028 : o.radius;
    SV.roundRect(x, 2, 2, out.width - 4, out.height - 4, r);
    x.fillStyle = o.bg || this.t.bg;
    x.fill();
    if (o.topBar !== false) {
      x.save();
      SV.roundRect(x, 2, 2, out.width - 4, out.height - 4, r);
      x.clip();
      x.fillStyle = o.topBar || this.t.accent;
      x.fillRect(0, 0, out.width, Math.max(6, 12 * this.u));
      x.restore();
    }
    x.lineWidth = Math.max(2, 3 * this.u);
    x.strokeStyle = this.t.edge;
    SV.roundRect(x, 2, 2, out.width - 4, out.height - 4, r);
    x.stroke();
    x.drawImage(this.c, 0, 0);
    return out;
  };

  // ---- 貼圖與網格 ----
  SV.tex = function (canvasOrImg) {
    const t = canvasOrImg instanceof HTMLCanvasElement ? new T.CanvasTexture(canvasOrImg) : new T.Texture(canvasOrImg);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = SV.maxAniso || 4;
    t.needsUpdate = true;
    return t;
  };

  // 把畫好的 canvas 變成指定寬度（公尺）的面板
  SV.panelMesh = function (cv, width, o) {
    o = o || {};
    const h = (width * cv.height) / cv.width;
    const m = new T.Mesh(
      new T.PlaneGeometry(width, h),
      new T.MeshBasicMaterial({ map: SV.tex(cv), transparent: true, alphaTest: 0.03, toneMapped: false, fog: false, side: o.double ? T.DoubleSide : T.FrontSide })
    );
    m.userData.h = h;
    m.userData.w = width;
    return m;
  };

  SV.disposeTree = function (root) {
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach((m) => { if (m.map) m.map.dispose(); if (m.uniforms && m.uniforms.map) m.uniforms.map.value.dispose(); m.dispose(); });
      }
    });
  };

  // 圓形柔邊貼圖（假陰影、光暈用）
  SV.radialTex = function (inner, outer, size) {
    size = size || 256;
    const c = SV.canvas(size, size), x = c.getContext('2d');
    const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    x.fillStyle = g;
    x.fillRect(0, 0, size, size);
    return SV.tex(c);
  };

  // 上下漸層貼圖（光柱、牆角暗部用）
  SV.vertTex = function (stops, w, h) {
    const c = SV.canvas(w || 8, h || 256), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, c.height);
    stops.forEach((s) => g.addColorStop(s[0], s[1]));
    x.fillStyle = g;
    x.fillRect(0, 0, c.width, c.height);
    return SV.tex(c);
  };

  SV.loadImages = function (map) {
    const out = {};
    return Promise.all(
      Object.keys(map).map(
        (k) =>
          new Promise((res) => {
            const im = new Image();
            im.onload = () => { out[k] = im; res(); };
            im.onerror = () => { console.warn('圖片載入失敗', k); res(); };
            im.src = map[k];
          })
      )
    ).then(() => out);
  };
})();
