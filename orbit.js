// Slide 3: work chạy trên dải Möbius hình số 8. Kéo để xoay, bấm card để xem, nút + để lại gần.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Hàng giữa dải là video, hai hàng mép là thiết kế.
// IMAGES: ['work/01.jpg', ...]   VIDEOS: [{ src: 'work/01.mp4' }, ...]
// Để trống thì dùng tạm khung hình + card chữ cho thiết kế, video mặt cho video.
// Mỗi file có thêm bản nét tên "-hd" (01.jpg -> 01-hd.jpg), chỉ tải khi bấm vào card.
const IMAGES = [1, 2, 3, 4].map(n => `work/thiet-ke-0${n}.jpg`);
const VIDEOS = [1, 2, 3, 4].map(n => ({ src: `work/video-0${n}.mp4` }));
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
  const cam = new THREE.PerspectiveCamera(50, 1, .02, 30);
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
  const fs = `uniform sampler2D map; uniform float asp, dim, reveal, vid, cols, depth; uniform vec4 crop; uniform vec2 hit; varying vec2 vUv;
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
      vec2 uv=vUv;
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

      c=mix(red,c,mix(depth,1.,reveal));
      c=mix(c,mix(red,c,.3),dim);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`;
  // đường số 8 (lemniscate), hai nhánh tách nhau theo z ở chỗ giao
  const M = 1600, P = [], T = [], U = [], cum = [0];
  const curve = t => {
    const k = 1 + Math.sin(t) ** 2;
    return new THREE.Vector3(1.75 * Math.cos(t) / k, 1.95 * Math.sin(t) * Math.cos(t) / k, 1.05 * Math.sin(t));
  };
  for (let i = 0; i <= M; i++) {
    const t = i / M * Math.PI * 2;
    P.push(curve(t));
    T.push(curve(t + 1e-4).sub(curve(t - 1e-4)).normalize());
    if (i) cum.push(cum[i - 1] + P[i].distanceTo(P[i - 1]));
  }
  const L = cum[M];
  // khung không tự xoắn, rồi cộng đúng nửa vòng xoắn => Möbius
  U.push(new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), T[0]).normalize());
  for (let i = 1; i <= M; i++) U.push(U[i - 1].clone().addScaledVector(T[i], -U[i - 1].dot(T[i])).normalize());
  const hol = Math.atan2(new THREE.Vector3().crossVectors(U[0], U[M]).dot(T[0]), U[0].dot(U[M]));
  for (let i = 0; i <= M; i++) U[i].applyAxisAngle(T[i], (Math.PI - hol) * cum[i] / L);

  const cards = [], W = .345, H = W * TH / TW, GAP = .285;
  const geo = new THREE.PlaneGeometry(W, H);
  const per = Math.round(2 * L / .375);
  [[GAP, false], [0, true], [-GAP, false]].forEach(([off, isVid], r) => {
    for (let j = 0; j < per; j++) {
      const si = isVid ? nImg + j % vlist.length : (j + r) % nImg;
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        uniforms: { map: { value: texs[si] }, crop: { value: si < nImg ? full : vlist[si - nImg] }, asp: { value: W / H }, dim: { value: 0 }, reveal: { value: 0 }, vid: { value: 0 }, cols: { value: 160 }, depth: { value: 1 }, hit: { value: new THREE.Vector2(.5, .5) } },
        vertexShader: vs, fragmentShader: fs,
      }));
      m.userData = { src: si, off, u: j / per * 2 * L, f: 0 };
      ball.add(m); cards.push(m);
    }
  });
  // đặt một card lên dải. u chạy 2 vòng: vòng đầu mặt trước, vòng sau mặt kia
  const fx = new THREE.Vector3(), fy = new THREE.Vector3(), fz = new THREE.Vector3(), basis = new THREE.Matrix4();
  function place(m, flow) {
    let u = (m.userData.u + flow) % (2 * L);
    const back = u >= L;
    if (back) u -= L;
    let lo = 0, hi = M;
    while (hi - lo > 1) { const c = (lo + hi) >> 1; if (cum[c] > u) hi = c; else lo = c; }
    const k = (u - cum[lo]) / (cum[hi] - cum[lo] || 1);
    fx.lerpVectors(T[lo], T[hi], k).normalize();
    fy.lerpVectors(U[lo], U[hi], k);
    fy.addScaledVector(fx, -fy.dot(fx)).normalize();
    if (back) fy.negate();
    fz.crossVectors(fx, fy);
    m.position.lerpVectors(P[lo], P[hi], k).addScaledVector(fy, m.userData.off).addScaledVector(fz, .006);
    m.quaternion.setFromRotationMatrix(basis.makeBasis(fx, fy, fz));
  }

  let far = 5.4, dist = 5.4, inside = false, focus = null, flow = 0;
  let vx = 0, vy = 0, rx = .44, ry = 0, drag = null, mx = 0, my = 0;
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5;
  }, { passive: true });
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const pad2 = n => String(n).padStart(2, '0');
  function ui() {
    num.textContent = pad2(focus ? focus.userData.src + 1 : 0) + ' / ' + pad2(texs.length);
    lab.textContent = focus || inside ? '[×] Đóng' : '[+] Lại gần';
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
    focus = null; inside = false; ui();
  }
  function open(m) {
    dropHD(); loadHD(m);
    focus = m; inside = false; vx = vy = 0;
    ui();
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
    if (hit) { hit.object.material.uniforms.hit.value.copy(hit.uv); open(hit.object); return; }
    // không trúng hẳn: lấy tấm gần con trỏ nhất trong vòng 70px
    let best = null, bd = 70;
    const v = new THREE.Vector3();
    cards.forEach(m => {
      m.getWorldPosition(v);
      const z = v.z;
      v.project(cam);
      if (v.z > 1) return;
      const dd = Math.hypot((v.x + 1) / 2 * b.width + b.left - e.clientX, (1 - v.y) / 2 * b.height + b.top - e.clientY) - z * 8;
      if (dd < bd) { bd = dd; best = m; }
    });
    if (best) { best.material.uniforms.hit.value.set(.5, .5); open(best); }
  });

  function size() {
    const w = sec.clientWidth, h = sec.clientHeight;
    ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    const tall = cam.aspect < .9;
    ball.userData.roll = tall ? Math.PI / 2 : 0;
    far = tall ? Math.max(5.2, 2.5 / cam.aspect) : Math.max(4.1, 6.7 / cam.aspect);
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
  let on = false, last = performance.now();
  const qR = new THREE.Quaternion(), eu = new THREE.Euler();
  const tp = new THREE.Vector3(), tq = new THREE.Quaternion();
  function loop(t) {
    if (!on) return;
    const dt = Math.min(3, (t - last) / 16.7); last = t;
    const e = 1 - Math.pow(.92, dt);
    const t2 = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const fit = Math.max(H / (2 * t2 * .6), W / (2 * t2 * cam.aspect * .84));
    if (!focus) {
      if (!drag) {
        ry += vy * dt; rx += vx * dt;
        const f = Math.pow(.95, dt); vy *= f; vx *= f;
        if (!reduce) flow += .0016 * dt;
      }
      rx = THREE.MathUtils.clamp(rx, -1.25, 1.25);
      const sway = reduce ? 0 : Math.sin(t * .00028) * .55 + mx * .7;
      qR.setFromEuler(eu.set(rx + (reduce ? 0 : my * .45), ry + sway, ball.userData.roll, 'XYZ'));
      ball.quaternion.slerp(qR, 1 - Math.pow(.88, dt));
      tp.set(0, 0, 0);
    } else {
      place(focus, flow);
      tq.copy(focus.quaternion).invert();
      ball.quaternion.slerp(tq, 1 - Math.pow(.93, dt));
      tp.copy(focus.position).applyQuaternion(ball.quaternion).negate();
    }
    ball.position.lerp(tp, 1 - Math.pow(.91, dt));
    dist += ((focus ? fit : inside ? far * .5 : far) - dist) * (1 - Math.pow(.945, dt));
    cam.position.z = dist;
    ball.updateMatrixWorld();
    cards.forEach(m => {
      place(m, flow);
      m.updateMatrixWorld();
      const sel = m === focus;
      const U_ = m.material.uniforms, u = U_.dim;
      u.value += ((focus && !sel ? 1 : 0) - u.value) * e;
      U_.vid.value = U_.map.value.isVideoTexture ? 1 : 0;
      density(m);
      // tấm nào chắn giữa camera và tấm đang xem thì ẩn đi
      m.visible = !focus || sel || wp.z < .06 || Math.hypot(wp.x, wp.y) > .75;
      U_.depth.value = focus ? 1 : THREE.MathUtils.clamp(.58 + wp.z * .48, .1, 1);
      const rv = U_.reveal;
      rv.value = sel ? Math.min(1, rv.value + dt / (reduce ? 1 : 75)) : Math.max(0, rv.value - dt / 40);
    });
    ren.render(scene, cam);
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
