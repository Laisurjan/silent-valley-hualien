/* 縱谷無言・虛實展間 — 後製與畫質分級（只用在螢幕模式；VR／AR 直接繪製，不經過這裡）
 * 1. 環境遮蔽（桌腳、牆角的接觸陰影）、光暈（只有真正的光源會發光）、暗角與去色帶
 * 2. 地板與水面的即時倒影
 * 3. 畫質三級：high／mid／low。觸控裝置從 mid 開始；跑不動時自動往下降，不會往上跳。
 *    網址加 ?q=high、?q=mid、?q=low 可以固定某一級。
 *
 * 文字面板的顏色不受後製影響：離屏緩衝標成 isXRRenderTarget，three.js 就會照原本的規則逐材質套用色調映射
 * （文字面板 toneMapped:false，不套），並且和直接繪製一樣在 sRGB 空間混色，半透明面板的深淺才會一致；光暈門檻設在純白以上，紙面不會發光。
 */
(function () {
  'use strict';
  const SV = window.SV, T = window.THREE;
  const TIERS = {
    high: { post: true, ao: true, mirror: true, pr: 2, msaa: 4 },
    mid: { post: true, ao: false, mirror: false, pr: 2, msaa: 2 },
    low: { post: false, ao: false, mirror: false, pr: 1.5, msaa: 0 },
  };
  let R, scene, camera, rt = null, quad, qCam, qScene, W = 0, H = 0, locked = false;
  let aoRT, aoRT2, bloom = [], mir = null, mirCam;
  const mats = {};
  SV.tier = 'high';
  SV.look = { ao: 1, vig: 0.12, rush: 0 }; // 各場景調整用

  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const sm = (fs, uniforms, extra) => new T.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false }, extra));
  const u = (v) => ({ value: v });

  const DEPTH = `
    uniform sampler2D tDepth; uniform mat4 pi;
    vec3 P(vec2 q){ vec4 p = pi * vec4(q * 2.0 - 1.0, textureLod(tDepth, q, 0.0).x * 2.0 - 1.0, 1.0); return p.xyz / p.w; }`;

  function build() {
    qCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    qScene = new T.Scene();
    quad = new T.Mesh(new T.PlaneGeometry(2, 2));
    quad.frustumCulled = false;
    qScene.add(quad);

    mats.ao = sm(`varying vec2 vUv; uniform vec2 px; uniform float ps; ${DEPTH}
      void main(){
        vec3 p = P(vUv);
        if (p.z < -24.0) { gl_FragColor = vec4(1.0); return; }
        vec3 l = p - P(vUv - vec2(px.x, 0.0)), r = P(vUv + vec2(px.x, 0.0)) - p;
        vec3 d = p - P(vUv - vec2(0.0, px.y)), t = P(vUv + vec2(0.0, px.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(t.z) ? d : t));
        float rad = 0.42, sr = clamp(rad * ps / -p.z, 0.004, 0.16);
        vec2 g = mod(floor(gl_FragCoord.xy), 4.0);
        float a0 = (g.x * 4.0 + g.y) / 16.0 * 6.2832, sum = 0.0;
        for (int i = 0; i < 12; i++) {
          float fi = (float(i) + 0.5) / 12.0, a = a0 + float(i) * 2.39996;
          vec2 o = vec2(cos(a), sin(a)) * sqrt(fi) * sr; o.x *= px.x / px.y;
          vec3 v = P(vUv + o) - p; float len = length(v);
          sum += max(0.0, dot(v, n) / (len + 1e-4) - 0.12) * smoothstep(1.0, 0.0, len / (rad * 1.6));
        }
        gl_FragColor = vec4(vec3(clamp(1.0 - sum / 12.0 * 2.1, 0.0, 1.0)), 1.0);
      }`, { tDepth: u(null), pi: u(new T.Matrix4()), px: u(new T.Vector2()), ps: u(1) });

    mats.aoBlur = sm(`varying vec2 vUv; uniform vec2 px; uniform sampler2D tA; ${DEPTH}
      void main(){
        float z = P(vUv).z, s = 0.0, w = 0.0;
        for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {
          vec2 q = vUv + (vec2(float(i), float(j)) - 1.5) * px;
          float k = 1.0 / (0.02 + abs(P(q).z - z)); s += textureLod(tA, q, 0.0).r * k; w += k;
        }
        gl_FragColor = vec4(vec3(s / w), 1.0);
      }`, { tA: u(null), tDepth: u(null), pi: u(new T.Matrix4()), px: u(new T.Vector2()) });

    // 只取亮於純白的部分：燈具、光柱、光點
    mats.bright = sm(`varying vec2 vUv; uniform sampler2D tC; uniform vec2 px;
      vec3 b(vec2 o){ return clamp(texture2D(tC, vUv + o * px).rgb - 1.02, 0.0, 5.0); }
      void main(){ gl_FragColor = vec4((b(vec2(-.5,-.5)) + b(vec2(.5,-.5)) + b(vec2(-.5,.5)) + b(vec2(.5,.5))) * 0.25, 1.0); }`, { tC: u(null), px: u(new T.Vector2()) });
    mats.down = sm(`varying vec2 vUv; uniform sampler2D tC; uniform vec2 px;
      void main(){ vec3 c = texture2D(tC, vUv).rgb * 4.0;
        c += texture2D(tC, vUv + px * vec2(-1.,-1.)).rgb + texture2D(tC, vUv + px * vec2(1.,-1.)).rgb + texture2D(tC, vUv + px * vec2(-1.,1.)).rgb + texture2D(tC, vUv + px * vec2(1.,1.)).rgb;
        gl_FragColor = vec4(c / 8.0, 1.0); }`, { tC: u(null), px: u(new T.Vector2()) });
    mats.up = sm(`varying vec2 vUv; uniform sampler2D tC; uniform vec2 px;
      void main(){ vec3 c = vec3(0.0);
        c += texture2D(tC, vUv + px * vec2(-1.,0.)).rgb + texture2D(tC, vUv + px * vec2(1.,0.)).rgb + texture2D(tC, vUv + px * vec2(0.,1.)).rgb + texture2D(tC, vUv + px * vec2(0.,-1.)).rgb;
        c = c * 2.0 + texture2D(tC, vUv + px * vec2(-1.,-1.)).rgb + texture2D(tC, vUv + px * vec2(1.,-1.)).rgb + texture2D(tC, vUv + px * vec2(-1.,1.)).rgb + texture2D(tC, vUv + px * vec2(1.,1.)).rgb;
        gl_FragColor = vec4(c / 12.0, 1.0); }`, { tC: u(null), px: u(new T.Vector2()) }, { blending: T.AdditiveBlending, transparent: true });

    mats.out = sm(`varying vec2 vUv; uniform sampler2D tC, tB, tA; uniform float aoK, vig, rush, asp;
      float h(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main(){
        vec2 q = vUv - 0.5;
        vec3 c = vec3(0.0);
        if (rush > 0.003) { // 走進畫裡時四周往外拉開的速度感，畫面中央保持清楚
          float j = h(gl_FragCoord.xy);
          for (int i = 0; i < 10; i++) c += textureLod(tC, 0.5 + q * (1.0 - rush * dot(q, q) * 1.6 * (float(i) + j) / 10.0), 0.0).rgb;
          c /= 10.0;
        } else c = texture2D(tC, vUv).rgb;
        if (aoK > 0.0) c *= mix(vec3(1.0), mix(vec3(0.42, 0.38, 0.36), vec3(1.0), texture2D(tA, vUv).r), aoK);
        c += texture2D(tB, vUv).rgb * 0.34;
        vec2 v = q * vec2(mix(1.0, asp, 0.35), 1.0);
        c *= 1.0 - vig * smoothstep(0.32, 0.95, length(v) * 1.25);
        gl_FragColor = vec4(clamp(c, 0.0, 1.0) + (h(gl_FragCoord.xy) - 0.5) / 255.0, 1.0); // 抖動去色帶：暗部漸層不會出現一圈一圈
      }`, { tC: u(null), tB: u(null), tA: u(null), aoK: u(0), vig: u(0), rush: u(0), asp: u(1) });
  }

  const hdr = (w, h, o) => new T.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), Object.assign({ type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }, o));
  function free() {
    [rt, aoRT, aoRT2].concat(bloom).forEach((t) => { if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } });
    rt = aoRT = aoRT2 = null; bloom = [];
  }
  function alloc() {
    free();
    const q = TIERS[SV.tier];
    if (!q.post || !W || !H) return true;
    rt = hdr(W, H, { samples: q.msaa, depthBuffer: true });
    rt.isXRRenderTarget = true; // 見檔頭說明
    rt.texture.colorSpace = T.SRGBColorSpace;
    if (q.ao) {
      rt.depthTexture = new T.DepthTexture(W, H, T.UnsignedIntType);
      const o = { type: T.UnsignedByteType };
      aoRT = hdr(W >> 1, H >> 1, o); aoRT2 = hdr(W >> 1, H >> 1, o);
    }
    for (let i = 0, w = W >> 1, h = H >> 1; i < 5 && w > 8 && h > 8; i++, w >>= 1, h >>= 1) bloom.push(hdr(w, h));
    // 有些手機不支援這種緩衝格式：先檢查，不行就直接繪製，免得一片黑
    R.setRenderTarget(rt);
    const gl = R.getContext(), ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    R.setRenderTarget(null);
    return ok;
  }
  function pass(mat, target) { quad.material = mat; R.setRenderTarget(target); R.render(qScene, qCam); }

  // ---------- 倒影 ----------
  // 一張共用的倒影貼圖；教室地板與各展間的水面各有一片接收的網格，同一時間只有一片可見。
  const mirrors = [];
  const MU = { tR: u(null), tN: u(null), time: u(0) };
  SV.mirror = function (parent, geo, o) {
    const m = new T.Mesh(geo, new T.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { tR: MU.tR, tN: MU.tN, time: MU.time, k: u(o.k || 0), rip: u(o.rip || 0), blur: u(o.blur || 0), rad: u(o.rad || 99) },
      vertexShader: 'varying vec4 vS; varying vec3 vW; varying vec2 vL; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vL = position.xy; gl_Position = projectionMatrix * viewMatrix * w; vS = gl_Position; }',
      fragmentShader: `varying vec4 vS; varying vec3 vW; varying vec2 vL; uniform sampler2D tR, tN; uniform float time, k, rip, blur, rad;
        void main(){
          vec3 V = cameraPosition - vW; float dist = length(V); float c = V.y / dist;
          vec2 n = texture2D(tN, vW.xz * 0.11 + time * vec2(0.008, 0.005)).rg + texture2D(tN, vW.zx * 0.27 - time * vec2(0.011, 0.007)).gr - 1.0;
          vec2 s = vS.xy / vS.w * 0.5 + 0.5; s.x = 1.0 - s.x;
          s += n * rip * vec2(0.5, 1.0) / (1.0 + dist * 0.25);
          vec3 r = texture2D(tR, s, blur).rgb;
          float f = 0.12 + 0.88 * pow(1.0 - clamp(c, 0.0, 1.0), 3.0);
          gl_FragColor = vec4(r, k * f * smoothstep(rad, rad * 0.62, length(vL)));
        }`,
    }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = o.y;
    m.renderOrder = 0.6;
    m.visible = false;
    parent.add(m);
    mirrors.push(m);
    return m;
  };
  SV.mirrorDrop = (m) => { const i = mirrors.indexOf(m); if (i >= 0) mirrors.splice(i, 1); };
  const pl = new T.Plane(), v4 = new T.Vector4(), qv = new T.Vector4(), eye = new T.Vector3(), nrm = new T.Vector3();
  const flip = new T.Matrix4().makeScale(1, -1, 1);
  function shownIn(o) { while (o) { if (o.userData.off || (o !== scene && !o.visible && !o.userData.mirror)) return false; o = o.parent; } return true; }
  function drawMirror() {
    let on = null;
    for (const m of mirrors) {
      m.userData.mirror = true;
      const want = TIERS[SV.tier].mirror && !R.xr.isPresenting && m.material.uniforms.k.value > 0.005 && shownIn(m.parent);
      m.visible = false;
      if (want) on = m;
    }
    if (!on) return;
    camera.getWorldDirection(nrm);
    if (Math.asin(nrm.y) - (camera.fov * Math.PI) / 360 > 0.02) return; // 抬頭看不到地板時省下來
    if (!mir) {
      mir = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter });
      mir.isXRRenderTarget = true;
      mir.texture.colorSpace = T.SRGBColorSpace;
      MU.tR.value = mir.texture;
      mirCam = new T.PerspectiveCamera();
      mirCam.matrixAutoUpdate = false;
    }
    const k = Math.min(0.5, 900 / W), w = Math.round(W * k), h = Math.round(H * k);
    if (mir.width !== w || mir.height !== h) mir.setSize(w, h);
    // 鏡像相機：位置對地面翻轉；用左右相反的右手座標系，取樣時再把 x 翻回來，三角形正反面才不會顛倒
    camera.matrixWorld.decompose(eye, mirCam.quaternion, mirCam.scale);
    mirCam.matrixWorld.copy(flip).multiply(camera.matrixWorld).multiply(new T.Matrix4().makeScale(-1, 1, 1));
    mirCam.matrixWorld.decompose(mirCam.position, mirCam.quaternion, mirCam.scale);
    mirCam.matrix.copy(mirCam.matrixWorld);
    mirCam.matrixWorldInverse.copy(mirCam.matrixWorld).invert();
    mirCam.projectionMatrix.copy(camera.projectionMatrix);
    // 斜裁切面：地面以下的東西不進倒影
    nrm.set(0, 1, 0);
    pl.setFromNormalAndCoplanarPoint(nrm, eye.set(0, on.position.y + 0.004, 0)).applyMatrix4(mirCam.matrixWorldInverse);
    v4.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
    const pm = mirCam.projectionMatrix, e = pm.elements;
    qv.set((Math.sign(v4.x) + e[8]) / e[0], (Math.sign(v4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    v4.multiplyScalar(2 / v4.dot(qv));
    e[2] = v4.x; e[6] = v4.y; e[10] = v4.z + 1; e[14] = v4.w;
    mirCam.projectionMatrixInverse.copy(pm).invert();
    const hid = SV.noMirror.filter((o) => o.visible);
    hid.forEach((o) => { o.visible = false; });
    R.setRenderTarget(mir);
    R.render(scene, mirCam);
    R.setRenderTarget(null);
    hid.forEach((o) => { o.visible = true; });
    on.visible = true;
  }
  SV.noMirror = []; // 不進倒影的東西（淡入淡出球、準星、貼地的圈）

  // ---------- 對外 ----------
  SV.postInit = function () {
    R = SV.renderer; scene = SV.scene; camera = SV.camera;
    MU.tN.value = SV.noiseTex();
    build();
    const want = (location.search.match(/[?&]q=(high|mid|low)\b/) || [])[1];
    locked = !!want;
    const touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    SV.tier = want || (touch ? 'mid' : 'high');
    const ext = R.extensions;
    if (!ext.has('EXT_color_buffer_float') && !ext.has('EXT_color_buffer_half_float')) SV.tier = 'low';
  };
  SV.postSize = function (w, h) {
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, TIERS[SV.tier].pr));
    R.setSize(w, h, false);
    W = R.domElement.width; H = R.domElement.height;
    if (!alloc()) { SV.tier = 'low'; alloc(); }
  };
  const proj = new T.Matrix4();
  SV.postRender = function (dt) {
    MU.time.value += dt;
    R.shadowMap.autoUpdate = false; // 桌椅不會動，影子只算一次；頭盔裡也沿用同一張，窗光才會被牆擋住
    drawMirror();
    if (R.xr.isPresenting || !rt) { R.render(scene, camera); return; }
    R.setRenderTarget(rt);
    R.render(scene, camera);
    const L = SV.look, aoK = TIERS[SV.tier].ao ? L.ao : 0;
    if (aoK > 0.02) {
      proj.copy(camera.projectionMatrixInverse);
      [mats.ao, mats.aoBlur].forEach((m) => { m.uniforms.tDepth.value = rt.depthTexture; m.uniforms.pi.value.copy(proj); m.uniforms.px.value.set(1 / aoRT.width, 1 / aoRT.height); });
      mats.ao.uniforms.ps.value = camera.projectionMatrix.elements[5] * 0.5;
      pass(mats.ao, aoRT);
      mats.aoBlur.uniforms.tA.value = aoRT.texture;
      pass(mats.aoBlur, aoRT2);
    }
    const setT = (m, t) => { m.uniforms.tC.value = t.texture; m.uniforms.px.value.set(1 / t.width, 1 / t.height); };
    setT(mats.bright, rt); pass(mats.bright, bloom[0]);
    for (let i = 1; i < bloom.length; i++) { setT(mats.down, bloom[i - 1]); pass(mats.down, bloom[i]); }
    R.autoClear = false;
    for (let i = bloom.length - 1; i > 0; i--) { setT(mats.up, bloom[i]); pass(mats.up, bloom[i - 1]); }
    R.autoClear = true;
    const o = mats.out.uniforms;
    o.tC.value = rt.texture; o.tB.value = bloom[0].texture; o.tA.value = aoRT2 ? aoRT2.texture : null;
    o.aoK.value = aoK > 0.02 ? aoK : 0; o.vig.value = L.vig; o.rush.value = L.rush; o.asp.value = W / H;
    pass(mats.out, null);
  };

  // 連續兩段（各 80 格）平均低於約 40 格／秒就降一級；切換場景、分頁在背景時不計
  let n = 0, sum = 0, bad = 0, skip = 3;
  SV.perfSkip = (s) => { skip = Math.max(skip, s); n = sum = 0; };
  SV.perfTick = function (raw) {
    if (locked || SV.tier === 'low' || R.xr.isPresenting) return;
    if (raw > 0.4 || document.hidden) return SV.perfSkip(1.5);
    if (skip > 0) { skip -= raw; return; }
    n++; sum += raw;
    if (n < 80) return;
    bad = sum / n > 0.025 ? bad + 1 : 0;
    n = sum = 0;
    if (bad >= 2) { bad = 0; SV.tier = SV.tier === 'high' ? 'mid' : 'low'; skip = 2; SV.resize(); }
  };
})();
