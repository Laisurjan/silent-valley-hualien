/* 縱谷無言・虛實展間 — 氛圍：光束、墨霧、水紋、草浪、會呼吸的畫、墨暈轉場
 * 全部由程式產生，只做風、水、霧、草、光這些自然景物；不畫人物、儀式、建築或圖紋。
 */
(function () {
  'use strict';
  const SV = window.SV, T = window.THREE, PI = Math.PI;
  const u = (v) => ({ value: v });
  const clock = (SV.clock = u(0));
  SV.calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); // 系統設定「減少動態」時不做晃動

  // ---------- 可無縫重複的雜訊貼圖（R、G、B 是三組互不相關的雲霧狀雜訊） ----------
  let nTex = null;
  SV.noiseTex = function () {
    if (nTex) return nTex;
    const N = 256, d = new Uint8Array(N * N * 4), r = SV.rng(515);
    for (let ch = 0; ch < 3; ch++) {
      const acc = new Float32Array(N * N);
      let amp = 0.5;
      for (let f = 4; f <= 64; f *= 2) {
        const g = new Float32Array(f * f).map(() => r());
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const x = (i / N) * f, y = (j / N) * f, x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0;
          const ux = a * a * (3 - 2 * a), uy = b * b * (3 - 2 * b), x1 = (x0 + 1) % f, y1 = (y0 + 1) % f;
          const t0 = g[y0 * f + x0] * (1 - ux) + g[y0 * f + x1] * ux, t1 = g[y1 * f + x0] * (1 - ux) + g[y1 * f + x1] * ux;
          acc[j * N + i] += (t0 * (1 - uy) + t1 * uy) * amp;
        }
        amp *= 0.5;
      }
      let lo = 9, hi = -9;
      acc.forEach((v) => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
      for (let i = 0; i < N * N; i++) d[i * 4 + ch] = ((acc[i] - lo) / (hi - lo)) * 255;
    }
    for (let i = 0; i < N * N; i++) d[i * 4 + 3] = 255;
    nTex = new T.DataTexture(d, N, N);
    nTex.wrapS = nTex.wrapT = T.RepeatWrapping;
    nTex.magFilter = T.LinearFilter; nTex.minFilter = T.LinearMipmapLinearFilter;
    nTex.generateMipmaps = true;
    nTex.needsUpdate = true;
    return nTex;
  };
  const shader = (o) => new T.ShaderMaterial(Object.assign({ transparent: true, depthWrite: false, toneMapped: false }, o, { uniforms: Object.assign({ tN: u(SV.noiseTex()), time: clock }, o.uniforms) }));
  const VW = 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  const HEAD = 'varying vec2 vUv; varying vec3 vW; uniform sampler2D tN; uniform float time;\n';

  // ---------- 墨暈轉場：淡入淡出不是整片變色，而是墨在紙上暈開（螢幕與頭盔共用） ----------
  SV.inkVeil = function () {
    const m = new T.Mesh(new T.SphereGeometry(0.25, 32, 20), new T.ShaderMaterial({
      side: T.BackSide, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { tN: u(SV.noiseTex()), col: u(new T.Color(0x0e0b08)), o: u(1), vig: u(0) },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vD; uniform sampler2D tN; uniform vec3 col; uniform float o, vig;
        void main(){
          vec3 d = normalize(vD);
          float n = texture2D(tN, d.xy * 0.42 + 0.3).r * 0.6 + texture2D(tN, d.zy * 0.42 + 0.7).g * 0.4;
          n = n * 0.75 + texture2D(tN, d.xy * 1.7 + d.z).b * 0.25;
          float edge = clamp((d.z + 1.0) * 0.5, 0.0, 1.0) * 0.35; // 從四周往中央暈進來
          float th = o * 1.62 - 0.2;
          float a = smoothstep(n - edge + 0.55 - 0.24, n - edge + 0.55 + 0.24, th + 0.14);
          a = mix(a, 1.0, smoothstep(0.9, 1.0, o)) * smoothstep(0.0, 0.08, o);
          vec3 c = col * (1.0 - 0.3 * a * (1.0 - a) * 4.0 * step(0.02, dot(col, vec3(0.333))));
          float v = vig * smoothstep(0.62, 0.30, -d.z * 0.5 + 0.0); // 頭盔平滑移動時收窄視野，減少暈眩
          gl_FragColor = vec4(mix(vec3(0.0), c, a / max(a + v, 1e-3)), max(a, v));
          #include <colorspace_fragment>
        }`,
    }));
    m.renderOrder = 9999;
    m.frustumCulled = false;
    return m;
  };

  // ---------- 會呼吸的畫：依明暗分遠近，走動時有視差；畫裡的霧緩緩流動 ----------
  SV.livePic = (img, haze) => shader({
    transparent: false, depthWrite: true,
    uniforms: { map: u(SV.tex(img)), haze: u(haze == null ? 0.5 : haze), k: u(SV.calm ? 0 : 1) },
    vertexShader: 'varying vec2 vUv; varying vec3 vV; void main(){ vUv = uv; vV = (inverse(modelMatrix) * vec4(cameraPosition,1.0)).xyz - position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; varying vec3 vV; uniform sampler2D map, tN; uniform float time, haze, k;
      void main(){
        vec2 uv0 = vUv * 0.94 + 0.03;
        float lum = dot(texture2D(map, uv0, 4.5).rgb, vec3(0.333));
        float far = clamp(lum * 0.75 + vUv.y * 0.5, 0.0, 1.0);          // 亮處與上方較遠
        vec2 par = clamp(vV.xy / max(vV.z, 0.3), -1.2, 1.2);
        vec2 q = clamp(uv0 - par * (far - 0.45) * 0.045 * k, 0.002, 0.998);
        vec3 c = texture2D(map, q).rgb;
        float n = texture2D(tN, vec2(q.x * 0.55 + time * 0.006, q.y * 1.1)).r * 0.6 + texture2D(tN, vec2(q.x * 1.1 - time * 0.009, q.y * 1.9 + 0.4)).g * 0.4;
        float band = smoothstep(0.1, 0.42, vUv.y) * smoothstep(0.82, 0.5, vUv.y);
        vec3 paper = texture2D(map, vec2(0.04, 0.96), 3.0).rgb;
        c = mix(c, paper, haze * k * band * smoothstep(0.46, 0.78, n));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });

  // ---------- 教室：窗光光束 ----------
  // 每扇窗沿日光方向拉出幾片極淡的光，合起來像空氣裡看得見的光束
  SV.lightShafts = function (parent, xs, zWall, dir) {
    const pos = [], uvs = [], idx = [], rows = 6;
    xs.forEach((x, w) => {
      for (let i = 0; i < rows; i++) {
        const y = 1.05 + (i / (rows - 1)) * 1.55, len = (y - 0.02) / -dir.y, b = pos.length / 3;
        [[-0.68, 0], [0.68, 0], [-0.68, 1], [0.68, 1]].forEach(([dx, t]) => { pos.push(x + dx + dir.x * len * t, y + dir.y * len * t, zWall + 0.06 + dir.z * len * t); uvs.push(dx > 0 ? 1 : 0, t + w * 2); });
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    const m = new T.Mesh(geo, shader({
      side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { k: u(1) }, vertexShader: VW,
      fragmentShader: HEAD + `uniform float k; void main(){
        float t = fract(vUv.y * 0.5) * 2.0;
        float a = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x) * (1.0 - t) * smoothstep(0.0, 0.05, t);
        a *= 0.55 + 0.9 * texture2D(tN, vW.xz * 0.16 + vec2(time * 0.007, vW.y * 0.2)).r;
        a *= smoothstep(0.3, 1.6, distance(cameraPosition, vW));
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * a * 0.062 * k, 1.0);
      }`,
    }));
    m.renderOrder = 6;
    m.frustumCulled = false;
    parent.add(m);
    return m;
  };

  // ---------- 展間：層層墨霧（繞一圈的圓筒，遠近兩層以不同速度流動，走動時產生景深） ----------
  function mistRing(R, h, y, col, k, sp) {
    const m = new T.Mesh(new T.CylinderGeometry(R, R, h, 64, 1, true), shader({
      side: T.BackSide, uniforms: { col: u(col), k: u(k), sp: u(sp) }, vertexShader: VW,
      fragmentShader: HEAD + `uniform vec3 col; uniform float k, sp; void main(){
        vec2 q = vec2(vUv.x * 4.0 + time * sp, vUv.y * 0.55);
        float n = texture2D(tN, q).r * 0.62 + texture2D(tN, vec2(vUv.x * 9.0 - time * sp * 1.7, vUv.y * 1.3 + 0.3)).g * 0.38;
        float v = smoothstep(0.0, 0.22, vUv.y) * pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.5);
        gl_FragColor = vec4(col, k * v * smoothstep(0.30, 0.72, n));
        #include <colorspace_fragment>
      }`,
    }));
    m.position.y = y + h / 2;
    m.renderOrder = -2;
    return m;
  }

  // 地面：紙上的水墨暈染；style 決定外圈是海浪、雲海還是土地
  SV.inkGround = function (R, paper, ink, style) {
    return shader({
      transparent: false, depthWrite: true,
      uniforms: { paper: u(paper), ink: u(ink), R: u(R) },
      defines: { STYLE: { sea: 1, cloud: 2, field: 3 }[style] || 0 },
      vertexShader: VW,
      fragmentShader: HEAD + `uniform vec3 paper, ink; uniform float R; void main(){
        float r = length(vW.xz), a = atan(vW.x, vW.z);
        float n = texture2D(tN, vW.xz * 0.045).r, n2 = texture2D(tN, vW.zx * 0.13 + 0.2).g, g = texture2D(tN, vW.xz * 0.9).b;
        float wash = smoothstep(0.42, 0.85, n * 0.7 + n2 * 0.3) * 0.20 + (g - 0.5) * 0.05;
        wash += smoothstep(2.0, 6.0, r) * 0.05;
        #if STYLE == 1
          // 浪：一道道墨線由外往內推，越近岸越淡，線條粗細隨雜訊變化
          float w = r * 1.15 + (n - 0.5) * 5.0 + time * 0.22;
          float ph = fract(w), line = smoothstep(0.0, 0.05, ph) * smoothstep(0.34, 0.06, ph);
          line *= smoothstep(0.32, 0.7, texture2D(tN, vec2(a * 0.95, r * 0.06 - time * 0.004)).g);
          float sea = smoothstep(5.7, 7.4, r);
          wash = mix(wash, 0.24 + 0.16 * n2 + line * 0.5, sea) + smoothstep(0.35, 0.0, abs(r - 6.6 - (n - 0.5) * 1.4 - sin(time * 0.35) * 0.18)) * 0.10;
        #elif STYLE == 2
          // 雲海：腳下是山頭，外圈是翻動的雲
          float c = texture2D(tN, vW.xz * 0.05 + time * vec2(0.004, 0.002)).r * 0.6 + texture2D(tN, vW.xz * 0.11 - time * vec2(0.003, 0.005)).b * 0.4;
          wash = mix(wash, smoothstep(0.62, 0.30, c) * 0.42, smoothstep(5.8, 8.0, r));
        #elif STYLE == 3
          float f = smoothstep(5.6, 8.0, r);
          wash += f * (0.10 + 0.24 * smoothstep(0.4, 0.75, n2));
        #endif
        wash *= smoothstep(R, R * 0.62, r); // 往地平線淡進紙色，和環景接起來
        gl_FragColor = vec4(mix(paper, ink, clamp(wash, 0.0, 0.8)), 1.0);
        #include <colorspace_fragment>
      }`,
    });
  };

  // 草浪：外圈平原上的芒草，隨風起伏
  function grass(n, r0, r1, paper) {
    const blade = new T.PlaneGeometry(1, 1, 1, 4);
    blade.translate(0, 0.5, 0);
    const m = new T.InstancedMesh(blade, shader({
      side: T.DoubleSide, transparent: false, depthWrite: true, uniforms: { paper: u(paper), k: u(SV.calm ? 0.25 : 1) },
      vertexShader: `varying vec2 vUv; varying float vS; varying float vR; uniform float time, k; uniform sampler2D tN;
        void main(){
          vUv = uv; vec4 b = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float h = length(instanceMatrix[1].xyz), s = fract(b.x * 7.31 + b.z * 3.17); vS = s; vR = length(b.xz);
          vec3 p = position; p.x *= mix(1.0, 0.12, uv.y);
          vec4 w = instanceMatrix * vec4(p, 1.0);
          float gust = texture2D(tN, b.xz * 0.035 - vec2(time * 0.035, time * 0.012)).r;
          float bend = uv.y * uv.y * h * (0.22 + s * 0.25 + (gust - 0.4) * 0.9 * k + sin(time * 1.7 + s * 6.28) * 0.05 * k);
          w.x += bend; w.z += bend * 0.35; w.y -= bend * bend * 0.35 / h;
          gl_Position = projectionMatrix * modelViewMatrix * w;
        }`,
      fragmentShader: `varying vec2 vUv; varying float vS; varying float vR; uniform vec3 paper;
        void main(){
          vec3 c = mix(vec3(0.060, 0.050, 0.040), vec3(0.36, 0.28, 0.17), pow(clamp(vUv.y, 0.0, 1.0), 1.3) * (0.55 + 0.45 * vS));
          gl_FragColor = vec4(mix(c, paper, clamp(0.18 + 0.62 * smoothstep(6.0, 15.0, vR), 0.0, 0.9)), 1.0);
          #include <colorspace_fragment>
        }`,
    }), n);
    const r = SV.rng(88), m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      let x, z, rad, a, tries = 0;
      do { // 成叢生長；門與正面的畫前留空
        const c = Math.floor(r() * 90), cr = SV.rng(c + 400);
        a = cr() * PI * 2 + (r() + r() - 1) * 0.2; rad = r0 + Math.pow(cr(), 0.8) * (r1 - r0) + (r() + r() - 1) * 1.0;
        x = Math.sin(a) * rad; z = -Math.cos(a) * rad;
      } while (tries++ < 20 && (rad < r0 || (Math.abs(x) < 2.6 && z < 0 && rad < 9)));
      const h = 0.35 + r() * 0.75;
      m.setMatrixAt(i, m4.compose(new T.Vector3(x, 0, z), q.setFromAxisAngle(up, r() * PI), new T.Vector3(0.022 + r() * 0.016, h, 1)));
    }
    m.frustumCulled = false;
    return m;
  }

  // ---------- 展間的天空 ----------
  // 天空依視線方向計算（等於無限遠），穹頂與環景共用同一個函式，所以山稜後面到頭頂是連續的一片，沒有接縫。
  // 刻意不畫太陽圓盤：這幾個事件多與日本殖民有關，圓日容易被讀成旗幟，只留一側柔和的天光。
  const SKY = {
    cepo: { zen: 0x9fb2b8, ink: 0x5f6e74, amt: 0.5, lo: 0.44, hi: 0.66, st: [0.24, 0.62], sp: 0.0035, glow: 0xfff3dc }, // 海岸：橫向拉長的層雲
    dafen: { zen: 0x9aa3aa, ink: 0x474f57, amt: 0.56, lo: 0.40, hi: 0.64, st: [0.42, 0.42], sp: 0.0045, glow: 0xf4f1e8 }, // 山上：厚重翻湧的雲
    cikasuan: { zen: 0xcdb384, ink: 0x8a7350, amt: 0.44, lo: 0.47, hi: 0.68, st: [0.2, 0.72], sp: 0.003, glow: 0xffe9bf }, // 平原：傍晚的長條薄雲
    truku: { zen: 0x2f6ea6, ink: 0xffffff, amt: 0.9, lo: 0.47, hi: 0.66, st: [0.44, 0.44], sp: 0.004, glow: 0xffffff }, // 峽谷：抬頭一線藍天與白雲
  };
  const SKYFN = `uniform vec3 hor, zen, skyInk, glow; uniform float amt, lo, hi, sp, live; uniform vec2 st;
    vec3 sky(vec3 d){
      float y = max(d.y, 0.0), t = time * sp * live;
      vec3 c = mix(hor, zen, smoothstep(0.10, 0.95, y) * 0.85);
      c = mix(c, glow, 0.5 * pow(max(dot(d, normalize(vec3(0.45, 0.5, -0.75))), 0.0), 5.0)); // 一側的天光
      vec2 p = d.xz / (y + 0.24) * st;
      vec2 wp = vec2(texture2D(tN, p * 0.6 + t).g, texture2D(tN, p.yx * 0.6 - t).b) - 0.5; // 讓雲緣捲曲
      float n = texture2D(tN, p + wp * 0.16 + vec2(t, t * 0.4)).r * 0.6 + texture2D(tN, p * 2.3 + wp * 0.2 - vec2(t * 0.7, t)).g * 0.28 + texture2D(tN, p * 5.7 + wp * 0.3).b * 0.12;
      float m = smoothstep(lo, hi, n), rim = m * (1.0 - m) * 4.0;       // rim：墨在紙上乾掉時留下的深邊
      float up = smoothstep(0.10, 0.52, y);                              // 低處淡、頭頂濃，標題文字後方保持乾淨
      return mix(c, skyInk, clamp(amt * up * (0.62 * m + 0.38 * rim), 0.0, 1.0));
    }`;
  const skyU = (id, hor) => { const s = SKY[id] || SKY.cepo; return { hor: u(hor), zen: u(new T.Color(s.zen)), skyInk: u(new T.Color(s.ink)), glow: u(new T.Color(s.glow)), amt: u(s.amt), lo: u(s.lo), hi: u(s.hi), sp: u(s.sp), live: u(SV.calm ? 0 : 1), st: u(new T.Vector2(s.st[0], s.st[1])) }; };
  SV.skyDome = function (id, hor) {
    const m = new T.Mesh(new T.SphereGeometry(42, 40, 24), shader({
      side: T.BackSide, transparent: false, uniforms: skyU(id, hor), vertexShader: VW,
      fragmentShader: HEAD + SKYFN + 'void main(){ gl_FragColor = vec4(sky(normalize(vW - cameraPosition)), 1.0);\n#include <colorspace_fragment>\n}',
    }));
    m.renderOrder = -10;
    return m;
  };
  // 環景：水墨那三間把紙色除掉、只留墨跡疊在天空上（像畫在透光的紙上）；彩色峽谷則讓上緣淡進天空
  SV.skyPano = (id, tx, paper, colored) => shader({
    side: T.BackSide, transparent: false, depthWrite: true, defines: colored ? { COLORED: 1 } : {},
    uniforms: Object.assign({ map: u(tx), paper: u(paper) }, skyU(id, paper)), vertexShader: VW,
    fragmentShader: HEAD + SKYFN + `uniform sampler2D map; uniform vec3 paper; void main(){
      vec3 s = sky(normalize(vW - cameraPosition)), c = texture2D(map, vec2(vUv.x * 2.0, vUv.y)).rgb;
      #ifdef COLORED
        float n = texture2D(tN, vec2(vUv.x * 6.0, vUv.y * 2.0)).r;
        c = mix(c, s, smoothstep(0.66, 1.0, vUv.y + (n - 0.5) * 0.18));
      #else
        c = s * mix(clamp(c / paper, 0.0, 1.12), vec3(1.0), smoothstep(0.78, 0.98, vUv.y));
      #endif
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
  });

  // 斜射進峽谷的光
  function sunRays() {
    const g = new T.Group();
    const mat = shader({
      side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: VW,
      fragmentShader: HEAD + `void main(){
        float a = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x) * smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
        a *= 0.35 + texture2D(tN, vec2(vW.x * 0.06 + time * 0.012, vW.z * 0.06)).r;
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.78) * a * 0.17, 1.0);
      }`,
    });
    [[-9, -11, 3.2], [-5.5, -14, 2.2], [8, -12.5, 3], [12, -7, 2.4], [-12.5, -3, 2.6]].forEach(([x, z, w]) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, 17), mat);
      m.position.set(x, 5.5, z);
      m.rotation.set(0, Math.atan2(-x, -z), 0.42);
      m.renderOrder = -1;
      g.add(m);
    });
    return g;
  }

  // 依事件的地景各配一種：海岸、峽谷、山、平原
  SV.chamberScape = function (id, grp, paper, colored) {
    const lite = SV.lite || SV.tier !== 'high', white = colored ? new T.Color(0xdfeaec) : paper.clone().lerp(new T.Color(0xffffff), 0.25);
    const k = { cepo: 0.7, truku: 0.5, dafen: 0.95, cikasuan: 0.75 }[id] || 0.7, low = colored ? -3 : -0.4;
    grp.add(mistRing(17.2, id === 'dafen' ? 8 : 5.5, low, white, k, 0.004));
    if (!lite) grp.add(mistRing(12.5, 3.4, low, white, k * 0.62, -0.007));
    if (id === 'cikasuan') grp.add(grass(lite ? 1100 : 3200, 6.4, 15, paper));
    if (id === 'truku' && SV.mode === 'screen') grp.add(sunRays());
    const w = { cepo: [0.5, 0.055], truku: [0.55, 0.03], dafen: [0.22, 0.012], cikasuan: [0.26, 0.014] }[id] || [0.25, 0.02];
    return SV.mirror(grp, new T.CircleGeometry(colored ? 7.6 : 13, 64), { k: w[0], rip: w[1], blur: id === 'cepo' || id === 'truku' ? 1.2 : 2.6, rad: colored ? 7.6 : 13, y: 0.006 });
  };
})();
