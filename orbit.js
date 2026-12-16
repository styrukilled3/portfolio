// Slide 3: quả cầu ghép từ card. Kéo để xoay, bấm card để xem, nút + để vào trong.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Hàng thiết kế và hàng video xen kẽ nhau, tính từ trên xuống: 1 thiết kế, 2 video, 3 thiết kế...
// IMAGES: ['work/01.jpg', ...]   VIDEOS: [{ src: 'work/01.mp4' }, ...]
// Để trống thì dùng tạm khung hình + card chữ cho thiết kế, video mặt cho video.
// Mỗi file có thêm bản nét tên "-hd" (01.jpg -> 01-hd.jpg), chỉ tải khi bấm vào card.
const IMAGES = [1, 2, 3, 4].map(n => `work/thiet-ke-0${n}.jpg`);
// WebM trước: H.264 giải mã bằng GPU hay bị đứng khi trang đang chạy WebGL
import { INFO } from './work/thong-tin.js';
const VEXT = document.createElement('video').canPlayType('video/webm; codecs="vp8"') ? 'webm' : 'mp4';
const VIDEOS = [1, 2, 3, 4].map(n => ({ src: `work/video-0${n}.${VEXT}` }));
// zoom, fx, fy: phóng và vị trí khung cắt 4:3 (chỉ dùng cho video tạm)
const TEMP_VIDEOS = [[1.45, .02, .3], [2.1, .08, .15], [1.75, .05, .65]]
  .map(crop => ({ src: 'slide-16x9-v4.mp4', crop }));

const sec = document.getElementById('orbit');
const cv = document.getElementById('orbitcv');
const num = document.getElementById('orbitnum');
const btn = document.getElementById('orbitbtn');
const lab = document.getElementById('orbitlab');

const TW = 512, TH = 384;
const RED = '#ab2804', CREAM = '#f6e4cc';
function mk() { const c = document.createElement('canvas'); c.width = TW; c.height = TH; return [c, c.getContext('2d')]; }
function cover(x, src, sw, sh, zoom, fx, fy) {
  let w = Math.min(sw, sh * TW / TH) / zoom, h = w * TH / TW;
  x.drawImage(src, (sw - w) * fx, (sh - h) * fy, w, h, 0, 0, TW, TH);
}
function textCard(word, i) {
  const [c, x] = mk(), inv = i % 2;
  x.fillStyle = inv ? '#7f1c02' : CREAM; x.fillRect(0, 0, TW, TH);
  x.fillStyle = inv ? CREAM : RED;
  x.font = '190px "Pinyon Script",cursive';
  const a = word[0], aw = x.measureText(a).width;
  x.font = '400 112px Jost,sans-serif';
  const bw = x.measureText(word.slice(1)).width, x0 = (TW - aw - bw) / 2;
  x.fillText(word.slice(1), x0 + aw, 240);
  x.font = '190px "Pinyon Script",cursive'; x.fillText(a, x0, 240);
  return c;
}
async function load(list) {
  const im = await Promise.all(list.map(async s => {
    const i = new Image(); i.src = s;
    try { await i.decode(); } catch { return null; }
    const [c, x] = mk(); cover(x, i, i.naturalWidth, i.naturalHeight, 1, .5, .5); return c;
  }));
  return im.filter(Boolean);
}
async function sources() {
  if (IMAGES.length) {
    const ok = await load(IMAGES);
    if (ok.length) return ok;
  }
  await Promise.all([document.fonts.load('190px "Pinyon Script"'), document.fonts.load('400 112px Jost')]).catch(() => {});
  const words = ['Poster', 'Motion', 'Brand', 'Logo', 'Web', 'Styru'].map(textCard);
  const fr = await load([1,2,3,4,5,6].map(n => `work/tam-${n}.jpg`)), out = [];
  words.forEach((w, i) => { if (fr[i]) out.push(fr[i]); out.push(w); });
  return out;
}

async function init() {
  const srcs = await sources();
  const ren = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true });
  ren.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(36, 1, .02, 30);
  const ball = new THREE.Group(); scene.add(ball);
  const texs = srcs.map(c => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  });
  const nImg = texs.length, vids = {}, players = [];
  const vlist = (VIDEOS.length ? VIDEOS : TEMP_VIDEOS).map(o => {
    let v = vids[o.src];
    if (!v) {
      const el = document.createElement('video');
      el.muted = el.loop = el.playsInline = true; el.preload = 'auto'; el.src = o.src;
      const t = new THREE.VideoTexture(el);
      t.colorSpace = THREE.SRGBColorSpace;
      v = vids[o.src] = { el, t }; players.push(el);
    }
    const uv = new THREE.Vector4(1, 1, 0, 0), [z, fx, fy] = o.crop || [1, .5, .5];
    const fit = () => {
      const a = v.el.videoWidth / v.el.videoHeight, r = TW / TH;
      const sx = Math.min(1, r / a) / z, sy = Math.min(1, a / r) / z;
      uv.set(sx, sy, (1 - sx) * fx, (1 - sy) * (1 - fy));
    };
    v.el.addEventListener('loadedmetadata', fit);
    texs.push(v.t);
    return uv;
  });
  const full = new THREE.Vector4(1, 1, 0, 0);
  const vs = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
  // Card là chấm dither kem trên đỏ; reveal > 0 thì loang từ chỗ bấm ra, lộ hình thật.
  const fs = `uniform sampler2D map; uniform float asp, dim, reveal, vid, cols; uniform vec4 crop; uniform vec2 hit; varying vec2 vUv;
    float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float b2(vec2 a){ a=floor(a); return fract(a.x/2.+a.y*a.y*.75); }
    float b8(vec2 a){ return b2(a*.25)*.0625+b2(a*.5)*.25+b2(a); }
    vec3 px(vec2 uv){
      vec3 c=texture2D(map,uv*crop.xy+crop.zw).rgb;
      if(vid>.5) c=pow(c,vec3(2.2));
      return c;
    }
    float lum(vec3 c){ return dot(pow(c,vec3(1./2.2)),vec3(.299,.587,.114)); }
    void main(){
      vec2 uv=vUv; if(!gl_FrontFacing) uv.x=1.-uv.x;
      vec2 G=vec2(cols,floor(cols/asp));
      float k=cols/104.;
      vec2 cell=floor(uv*G);
      float n=h21(cell);
      // rìa rụng chấm
      vec2 e2=min(cell+.5,G-cell-.5);
      vec2 q=uv*vec2(asp,1.)*7., qi=floor(q), qf=smoothstep(0.,1.,fract(q));
      float wob=mix(mix(h21(qi),h21(qi+vec2(1,0)),qf.x),mix(h21(qi+vec2(0,1)),h21(qi+vec2(1,1)),qf.x),qf.y);
      float band=mix(20.,3.4,reveal)*k;
      float keep=smoothstep(0.,band,min(e2.x,e2.y)+(wob-.5)*band*.9);
      if(n>keep*keep) discard;

      vec2 cuv=(cell+.5)/G;
      float l=lum(px(cuv));
      float bg=(lum(px(vec2(.015,.5)))+lum(px(vec2(.985,.5))))*.5;
      float ink=mix(l,1.-l,step(.55,bg));
      ink=mix(.11,1.,pow(smoothstep(.02,.82,ink),.8));
      // đậm ở giữa, càng ra mép càng nhạt
      float rr=length((cuv-.5)*2.*vec2(.92,1.))+(wob-.5)*.3;
      ink*=mix(.06,1.,1.-smoothstep(.22,1.08,rr));
      vec2 f=abs(fract(uv*G)-.5);
      float on=step(b8(cell)+.008,ink)*step(max(f.x,f.y),.47);
      vec3 red=pow(vec3(.671,.157,.016),vec3(2.2)), cream=pow(vec3(.965,.894,.8),vec3(2.2));
      vec3 c=mix(red,cream,on);

      float r=reveal*1.75-length((cuv-hit)*vec2(asp,1.))-n*.28;
      if(r>0.) c=px(uv);
      else if(r>-.09 && reveal>.001){ if(h21(cell+9.)<.35) discard; c=mix(red,cream,step(.45,h21(cell+4.))); }

      if(!gl_FrontFacing) c=mix(red,c,.28);
      c=mix(c,mix(red,c,.3),dim);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`;
  const rows = [[-64, 6], [-39, 10], [-13, 12], [13, 12], [39, 10], [64, 6]];
  const cards = [], Z = new THREE.Vector3(0, 0, 1);
  const W = .44, H = W * TH / TW;
  let kImg = 0, kVid = 0;
  rows.forEach(([lat, n], r) => {
    const phi = THREE.MathUtils.degToRad(lat);
    const isVid = (rows.length - 1 - r) % 2 === 1;
    for (let j = 0; j < n; j++) {
      const th = (j + (r % 2) * .5) / n * Math.PI * 2;
      const si = isVid ? nImg + kVid++ % vlist.length : kImg++ % nImg;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.ShaderMaterial({
        uniforms: { map: { value: texs[si] }, crop: { value: si < nImg ? full : vlist[si - nImg] }, asp: { value: W / H }, dim: { value: 0 }, reveal: { value: 0 }, vid: { value: 0 }, cols: { value: 160 }, hit: { value: new THREE.Vector2(.5, .5) } },
        vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide,
      }));
      m.position.set(Math.cos(phi) * Math.sin(th), Math.sin(phi), Math.cos(phi) * Math.cos(th));
      m.rotation.order = 'YXZ'; m.rotation.set(-phi, th, 0);
      m.userData = { src: si, row: r, j, n, isVid };
      ball.add(m); cards.push(m);
    }
  });

  let far = 5.4, dist = 5.4, inside = false, focus = null;
  let vx = 0, vy = 0, rx = .12, ry = 0, drag = null;
  const qT = new THREE.Quaternion();
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const pad2 = n => String(n).padStart(2, '0');
  function ui() {
    num.textContent = pad2(focus ? focus.userData.src + 1 : 0) + ' / ' + pad2(texs.length);
    lab.textContent = focus || inside ? '[×] Đóng' : '[+] Vào trong';
  }
  // bản nét: chỉ tải khi đang xem, đóng thì bỏ
  let hd = null;
  function dropHD() {
    if (!hd) return;
    const u = hd.m.material.uniforms;
    u.map.value = hd.map; u.crop.value = hd.crop;
    if (hd.el) { hd.el.pause(); hd.el.removeAttribute('src'); hd.el.load(); }
    if (hd.t) hd.t.dispose();
    hd = null;
  }
  function loadHD(m) {
    const si = m.userData.src, isV = si >= nImg;
    const path = isV ? (VIDEOS[si - nImg] || {}).src : IMAGES[si];
    if (!path) return;
    const url = path.replace(/(\.\w+)$/, '-hd$1'), u = m.material.uniforms;
    const h = hd = { m, map: u.map.value, crop: u.crop.value };
    const use = t => {
      if (hd !== h) { t.dispose(); return; }
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      h.t = t; u.map.value = t; u.crop.value = full;
    };
    if (isV) {
      const el = h.el = document.createElement('video'), low = texs[si].image;
      el.muted = el.loop = el.playsInline = true; el.preload = 'auto';
      el.addEventListener('loadedmetadata', () => { el.currentTime = low.currentTime; el.play().catch(() => {}); }, { once: true });
      el.addEventListener('playing', () => use(new THREE.VideoTexture(el)), { once: true });
      el.src = url;
    } else {
      new THREE.TextureLoader().load(url, use);
    }
  }
  function close() {
    dropHD();
    if (focus) {
      // trả góc xoay hiện tại về rx/ry để xoay tiếp không bị giật
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(ball.quaternion.clone().invert());
      ry = -Math.atan2(f.x, f.z); rx = Math.asin(THREE.MathUtils.clamp(f.y, -1, 1));
    }
    focus = null; inside = false; ui();
  }
  function open(m) {
    dropHD(); loadHD(m);
    focus = m; inside = false; vx = vy = 0;
    qT.copy(m.quaternion).invert(); ui();
  }
  btn.addEventListener('click', () => { if (focus || inside) close(); else { inside = true; ui(); } });
  addEventListener('keydown', e => { if (e.key === 'Escape' && (focus || inside)) close(); });

  const ray = new THREE.Raycaster();
  cv.addEventListener('pointerdown', e => {
    drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false };
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) drag.moved = true;
    if (!drag.moved) return;
    if (focus) close();
    const s = (inside ? 2.2 : 4.2) / cv.clientHeight;
    vy = dx * s; vx = dy * s; ry += vy; rx += vx;
  });
  cv.addEventListener('pointercancel', () => { drag = null; });
  cv.addEventListener('pointerup', e => {
    const d = drag; drag = null;
    if (!d || d.moved) return;
    if (focus) { close(); return; }
    const b = cv.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), cam);
    const hit = ray.intersectObjects(cards)[0];
    if (hit) { hit.object.material.uniforms.hit.value.copy(hit.uv); open(hit.object); }
  });

  function size() {
    const w = sec.clientWidth, h = sec.clientHeight;
    ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    far = 4.5 * Math.max(1, 1.02 / cam.aspect);
  }
  new ResizeObserver(size).observe(sec); size();
  dist = far;

  // ô chấm giữ khoảng 1.5px trên màn hình, card to thì chia nhiều ô hơn
  const wp = new THREE.Vector3();
  function density(m) {
    m.getWorldPosition(wp);
    const depth = Math.max(.25, cam.position.z - wp.z);
    const px = W / depth * sec.clientHeight / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const c = Math.min(720, Math.max(96, px / 1.5));
    const q = 96 * Math.pow(1.25, Math.round(Math.log(c / 96) / Math.log(1.25)));
    m.material.uniforms.cols.value = Math.round(q);
  }
  // logo chấm xoay nhẹ ở góc dưới trái
  const lScene = new THREE.Scene(), lPivot = new THREE.Group();
  const lCam = new THREE.OrthographicCamera(-.6, .6, .6, -.6, -10, 10);
  lScene.add(lPivot);
  let lReady = false;
  const lMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { cs: { value: 1.5 * ren.getPixelRatio() } },
    vertexShader: `varying vec3 vP; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform float cs; varying vec3 vP;
      float b2(vec2 a){ a=floor(a); return fract(a.x/2.+a.y*a.y*.75); }
      float b8(vec2 a){ return b2(a*.25)*.0625+b2(a*.5)*.25+b2(a); }
      void main(){
        vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));
        float d=max(dot(n,normalize(vec3(-.55,.6,.6))),0.);
        float l=.2+.85*pow(d,1.4)+.35*pow(1.-abs(n.z),2.);
        if(b8(gl_FragCoord.xy/cs)+.008>l) discard;
        gl_FragColor=vec4(.965,.894,.8,1.);
      }`,
  });
  new GLTFLoader().load('styru-logo.glb', g => {
    const o = g.scene, box = new THREE.Box3().setFromObject(o);
    o.position.sub(box.getCenter(new THREE.Vector3()));
    o.traverse(c => { if (c.isMesh) c.material = lMat; });
    lPivot.add(o);
    lPivot.scale.setScalar(1 / box.getSize(new THREE.Vector3()).y);
    lReady = true;
  });
  function drawLogo(t) {
    const w = sec.clientWidth, h = sec.clientHeight;
    if (!lReady || w < 800) return;
    const sz = Math.min(w * .1, h * .19);
    lPivot.rotation.set(.08, reduce ? 0 : t * .00045, 0);
    ren.autoClear = false; ren.clearDepth();
    ren.setViewport(w * .02, h * .05, sz, sz);
    ren.render(lScene, lCam);
    ren.setViewport(0, 0, w, h);
    ren.autoClear = true;
  }
  // call sheet: mỗi lúc một hàng sáng, tên hàng là chữ chấm vỡ ra rồi ráp thành tên kế
  const HOLD = 4200;
  let act = 0, actAt = -1e9, sheetOn = false, fontsOk = false, built = '';
  Promise.all([document.fonts.load('100px "Pinyon Script"'), document.fonts.load('400 100px Jost')]).catch(() => {}).then(() => { fontsOk = true; });
  function makeSheet(side, shift) {
  let lock = null, shown = -1, infoAt = 0, mob = false, al = side;
  const rowNo = () => (act + shift) % rows.length;
  const lc = document.createElement('canvas'), lx = lc.getContext('2d');
  lc.setAttribute('aria-hidden', 'true');
  lc.style.cssText = 'position:absolute;pointer-events:none;transition:opacity .5s;opacity:0';
  sec.appendChild(lc);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transition:opacity .5s;opacity:0';
  svg.innerHTML = '<path fill="none" stroke="#f6e4cc"/><path fill="none" stroke="#f6e4cc" opacity=".5"/>';
  sec.appendChild(svg);
  const [boxP, lineP] = svg.children;
  const pts = [];
  let LW = 0, LH = 0, LX = 0, LY = 0, MY = 0, ax = 0, ay = 0;
  function words(top) { return top % 2 ? ['Visual', 'motion'] : ['Logo']; }
  function morph(w, h) {
    const R = h / 2 / (far * Math.tan(THREE.MathUtils.degToRad(18)));
    const gap = R + Math.min(150, w * .09);
    LX = side > 0 ? w / 2 + gap : 12;
    LW = w / 2 - gap - 12; LH = Math.min(450, h * .6); LY = h * .5 - LH / 2;
    // mobile: một cái trên cầu bên phải, một cái dưới cầu bên trái
    mob = w < 900; al = mob ? -side : side;
    if (mob) {
      LW = Math.min(280, w * .64); LH = 186;
      LX = side > 0 ? w - LW : 0;
      LY = side > 0 ? h / 2 - R - LH + 4 : h / 2 + R - 4;
    }
    const d = Math.min(2, devicePixelRatio || 1);
    if (lc.width !== Math.round(LW * d) || lc.height !== Math.round(LH * d)) {
      lc.width = Math.round(LW * d); lc.height = Math.round(LH * d);
      Object.assign(lc.style, { left: LX + 'px', top: LY + 'px', width: LW + 'px', height: LH + 'px' });
    }
    const lines = words(rowNo());
    const o = document.createElement('canvas'); o.width = Math.round(LW); o.height = Math.round(LH);
    const x = o.getContext('2d', { willReadFrequently: true });
    let fs = mob ? Math.min(38, w * .095) : Math.min(76, h * .098);
    const width = (t, f) => {
      x.font = `${f * 1.35}px "Pinyon Script"`; const a = x.measureText(t[0]).width;
      x.font = `400 ${f}px Jost`; return a + x.measureText(t.slice(1)).width;
    };
    x.font = `400 ${fs}px Jost`;
    fs *= Math.min(1, (LW - 40) / Math.max(width('Visual', fs), width('motion', fs)));
    x.fillStyle = '#fff';
    const lh = fs * .98, y0 = (mob ? LH - 56 : LH) / 2 - (lines.length - 1) * lh / 2 + fs * .2;
    lines.forEach((t, i) => {
      let px = al > 0 ? 24 : LW - 24 - (i === 0 ? width(t, fs) : (x.font = `400 ${fs}px Jost`, x.measureText(t).width));
      if (i === 0) {
        x.font = `${fs * 1.35}px "Pinyon Script"`; x.fillText(t[0], px, y0);
        px += x.measureText(t[0]).width; t = t.slice(1);
      }
      x.font = `400 ${fs}px Jost`; x.fillText(t, px, y0 + i * lh);
    });
    MY = y0 + (lines.length - 1) * lh + fs * (mob ? .95 : .62);
    const img = x.getImageData(0, 0, o.width, o.height).data, tg = [];
    for (let j = 0; j < o.height; j += 2) for (let i = 0; i < o.width; i += 2)
      if (img[(j * o.width + i) * 4 + 3] > 110) tg.push([i, j]);
    tg.sort(() => Math.random() - .5);
    while (pts.length < tg.length) {
      const src = pts.length ? pts[Math.random() * pts.length | 0] : { x: LW * .3, y: LH / 2 };
      pts.push({ x: src.x, y: src.y, vx: 0, vy: 0, tx: 0, ty: 0, on: true, a: 0, r: Math.random() });
    }
    pts.forEach((q, i) => {
      q.on = i < tg.length;
      q.fx = q.x; q.fy = q.y;
      if (q.on) { q.tx = tg[i][0]; q.ty = tg[i][1]; } else { q.tx = q.x; q.ty = q.y; }
      const an = Math.random() * 6.283, f = reduce ? 0 : 10 + Math.random() * Math.random() * 90;
      q.vx = Math.cos(an) * f; q.vy = Math.sin(an) * f;
    });
  }
  function draw(t, dt, w, h, changed) {
    if (changed) shown = -1;
    if (changed) { lock = null; morph(w, h); }
    const row = rows.length - 1 - rowNo();
    if (!lock || facing(lock) < .35) {
      let best = null, bs = -9;
      cards.forEach(m => {
        if (m.userData.row !== row) return;
        let v = facing(m); if (v < .5) v -= 2;
        m.getWorldPosition(cp); v += side * cp.x * .7;
        if (v > bs) { bs = v; best = m; }
      });
      lock = best;
    }
    const [cx, cy] = scr(lock.getWorldPosition(cp), w, h);
    const k = 1 - Math.pow(.84, dt);
    if (!ax) { ax = cx; ay = cy; }
    ax += (cx - ax) * k; ay += (cy - ay) * k;
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => {
      const q = scr(lock.localToWorld(cp.set(x * W * .29, y * H * .29, 0)), w, h);
      return [q[0] + ax - cx, q[1] + ay - cy];
    });
    let d = '';
    const f = n => n.toFixed(1);
    c.forEach((q, i) => {
      const a = c[(i + 3) % 4], b = c[(i + 1) % 4], s_ = .22;
      d += `M${f(q[0] + (a[0] - q[0]) * s_)} ${f(q[1] + (a[1] - q[1]) * s_)}L${f(q[0])} ${f(q[1])}L${f(q[0] + (b[0] - q[0]) * s_)} ${f(q[1] + (b[1] - q[1]) * s_)}`;
    });
    boxP.setAttribute('d', d);
    lineP.setAttribute('d', mob
      ? `M${f(ax)} ${f(ay)}L${f(side > 0 ? LX + LW - 40 : LX + 40)} ${f(side > 0 ? LY + LH : LY + 6)}`
      : `M${f(ax)} ${f(ay)}L${f(side > 0 ? LX - 12 : LX + LW + 12)} ${f(h / 2)}L${f(side > 0 ? LX + 12 : LX + LW - 12)} ${f(h / 2)}`);
    const dpr = lc.width / LW;
    lx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lx.clearRect(0, 0, LW, LH);
    lx.fillStyle = '#f6e4cc';
    for (const q of pts) {
      let p = Math.min(1, Math.max(0, ((t - actAt) / 1100 - q.r * .3) / .7));
      p = p * p * (3 - 2 * p);
      const burst = Math.sin(Math.PI * p);
      q.x = q.fx + (q.tx - q.fx) * p + q.vx * burst;
      q.y = q.fy + (q.ty - q.fy) * p + q.vy * burst;
      q.a = q.on ? Math.min(1, q.a + .08 * dt) : 1 - p;
      if (q.a < .03) continue;
      lx.globalAlpha = q.a * (.7 + q.r * .3);
      lx.fillRect(q.x, q.y, 1.5, 1.5);
    }
    lx.globalAlpha = .65;
    lx.font = '11px Consolas, "SF Mono", Menlo, monospace';
    lx.fillText(pad2(rowNo() + 1) + ' / ' + pad2(rows.length), al > 0 ? 26 : LW - 182, MY);
    lx.fillRect(al > 0 ? 92 : LW - 116, MY - 4, 90 * Math.min(1, (t - actAt) / HOLD), 1);
    // thông tin project của tấm đang khoá, gõ ra từng chữ
    const si = lock.userData.src;
    if (si !== shown || changed) { shown = si; infoAt = t; }
    const path = si < nImg ? IMAGES[si] : (VIDEOS[si - nImg] || {}).src;
    const info = path && INFO[path.split('/').pop().replace(/\.\w+$/, '')];
    if (info) {
      let left = reduce ? 1e9 : Math.max(0, (t - infoAt - (t - actAt < 1100 ? 500 : 0)) / 14);
      const ix = al > 0 ? 26 : LW - 26, iw = LW - 32;
      let iy = MY + (mob ? 22 : 30);
      lx.textAlign = 'left';
      for (const [txt, size, alpha, gap] of [[info.ten, mob ? 12 : 13, 1, mob ? 17 : 21], [info.mang, 11, .7, 16], [info.viec, 11, .7, 16]]) {
        if (!txt) continue;
        lx.font = `${size}px Consolas, "SF Mono", Menlo, monospace`;
        const tw = lx.measureText(txt).width, sq = Math.min(1, iw / tw);
        const part = txt.slice(0, Math.floor(left)); left = Math.max(0, left - txt.length);
        lx.globalAlpha = alpha;
        lx.save();
        lx.translate(al > 0 ? ix : ix - tw * sq, iy); lx.scale(sq, 1);
        lx.fillText(part, 0, 0);
        lx.restore();
        iy += gap;
      }
    }
    lx.globalAlpha = 1;
  }
  return { lc, svg, draw };
  }
  const cp = new THREE.Vector3(), cn = new THREE.Vector3();
  function facing(m) {
    m.getWorldPosition(cp); cn.copy(cp).normalize();
    return cn.dot(cp.sub(cam.position).negate().normalize());
  }
  function scr(v, w, h) { v.project(cam); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h]; }
  const sheets = [makeSheet(1, 0), makeSheet(-1, 3)];
  function runSheet(t, dt) {
    const w = sec.clientWidth, h = sec.clientHeight;
    sheetOn = !focus && !inside && fontsOk;
    sheets.forEach(o => o.lc.style.opacity = o.svg.style.opacity = sheetOn ? 1 : 0);
    if (!sheetOn) return;
    let changed = false;
    if (t - actAt > HOLD) {
      if (actAt > 0) act = (act + 1) % rows.length;
      actAt = t; changed = true;
    }
    const key = w + 'x' + h;
    if (key !== built) { built = key; changed = true; }
    sheets.forEach(o => o.draw(t, dt, w, h, changed));
  }
  let on = false, last = performance.now();
  const qR = new THREE.Quaternion(), eu = new THREE.Euler();
  function loop(t) {
    if (!on) return;
    const dt = Math.min(3, (t - last) / 16.7); last = t;
    const e = 1 - Math.pow(.92, dt);
    if (focus) {
      ball.quaternion.slerp(qT, e);
    } else {
      if (!drag) {
        ry += vy * dt; rx += vx * dt;
        const f = Math.pow(.95, dt); vy *= f; vx *= f;
        if (!reduce) ry += .0022 * dt;
      }
      rx = THREE.MathUtils.clamp(rx, -1.25, 1.25);
      qR.setFromEuler(eu.set(rx, ry, 0, 'XYZ'));
      ball.quaternion.slerp(qR, 1 - Math.pow(.8, dt));
    }
    let to = far;
    if (inside) to = .25;
    if (focus) {
      const t2 = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
      to = 1.16 + Math.max(H / (2 * t2 * .62), W / (2 * t2 * cam.aspect * .84));
    }
    cards.forEach(m => m.position.setLength(m.position.length() + ((m === focus ? 1.16 : 1) - m.position.length()) * e));
    dist += (to - dist) * (1 - Math.pow(.94, dt));
    cam.position.z = dist;
    cam.fov += ((inside ? 72 : 36) - cam.fov) * e; cam.updateProjectionMatrix();
    cards.forEach(m => {
      const U = m.material.uniforms, u = U.dim;
      u.value += ((focus && m !== focus ? 1 : 0) - u.value) * e;
      U.vid.value = U.map.value.isVideoTexture ? 1 : 0;
      density(m);
      const rv = U.reveal;
      rv.value = m === focus ? Math.min(1, rv.value + dt / (reduce ? 1 : 75)) : Math.max(0, rv.value - dt / 40);
    });
    ren.render(scene, cam);
    runSheet(t, dt);
    drawLogo(t);
    requestAnimationFrame(loop);
  }
  new IntersectionObserver(es => {
    const v = es[0].isIntersecting;
    players.forEach(p => { if (v) p.play().catch(() => {}); else p.pause(); });
    if (v && !on) { on = true; last = performance.now(); requestAnimationFrame(loop); }
    on = v;
  }).observe(sec);
  ui();
}

// nền chấm nhẹ: dither thưa như vùng tối trong video mặt, tan dần ở mép trên dưới
(function () {
  const bg = document.createElement('canvas');
  bg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  bg.setAttribute('aria-hidden', 'true');
  sec.insertBefore(bg, sec.firstChild);
  const B = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,
             3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];
  const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const sm = t => t * t * (3 - 2 * t);
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), v = sm(y - j);
    const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }
  function draw() {
    const d = Math.min(2, devicePixelRatio || 1), w = sec.clientWidth, h = sec.clientHeight, P = 3;
    bg.width = w * d; bg.height = h * d;
    const x = bg.getContext('2d');
    x.scale(d, d); x.fillStyle = 'rgba(246,228,204,.2)';
    for (let j = 0; j * P < h; j++) {
      const y = j * P / h, fade = sm(Math.min(1, Math.min(y, 1 - y) / .2));
      for (let i = 0; i * P < w; i++) {
        const dens = (.035 + .15 * Math.pow(noise(i / 70, j / 70), 2)) * fade;
        if ((B[(j & 7) * 8 + (i & 7)] + .5) / 64 < dens) x.fillRect(i * P, j * P, 1.5, 1.5);
      }
    }
  }
  let t;
  new ResizeObserver(() => { clearTimeout(t); t = setTimeout(draw, 120); }).observe(sec);
})();

// chỉ dựng khi sắp cuộn tới
const pre = new IntersectionObserver(es => {
  if (es[0].isIntersecting) { pre.disconnect(); init(); }
}, { rootMargin: '600px' });
pre.observe(sec);
