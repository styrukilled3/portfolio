// Slide 1: logo 3D xoay liên tục. Chuột lướt tới đâu kim loại loang thành hạt rồi tự lành (theo ref Logios).
// Kéo để xoay nhanh, bấm để vỡ nhẹ.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';

const intro = document.getElementById('intro');
const hit = document.getElementById('logohit');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
r.setPixelRatio(Math.min(2, devicePixelRatio));
r.toneMapping = THREE.ACESFilmicToneMapping;
r.toneMappingExposure = 1.05;
r.setClearColor(0x000000, 0);
r.domElement.id = 'logo3d';
r.domElement.setAttribute('aria-hidden', 'true');
intro.prepend(r.domElement);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
const key = new THREE.DirectionalLight(0xe8f0ff, 2.6); key.position.set(-3, 3, 4); scene.add(key);
const fill = new THREE.DirectionalLight(0xffb8a0, 1.3); fill.position.set(4, -1, 2); scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 1.8); rim.position.set(0, 2, -4); scene.add(rim);

const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -4000, 4000);
cam.position.z = 2000;

// lớp hậu kỳ: logo render vào target, vệt chuột quyết định chỗ nào biến thành hạt
const rt = new THREE.WebGLRenderTarget(2, 2, { samples: 4, type: THREE.HalfFloatType });
const rtB = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
// chữ Styru khổng lồ chạy sau logo
let textTex = new THREE.Texture(), textAspect = 3, textOff = 0, boost = 0, lastScroll = scrollY;
function buildText() {
  const fs = 560, c = document.createElement('canvas'), x = c.getContext('2d');
  const fS = `${fs * 1.3}px "Pinyon Script"`, fN = `400 ${fs}px Jost`;
  x.font = fS; const wS = x.measureText('S').width;
  x.font = fN; const wN = x.measureText('tyru').width;
  const lead = fs * 0.2, gap = fs * 0.03, tail = fs * 0.95;
  c.width = Math.ceil(lead + wS + gap + wN + tail); c.height = Math.ceil(fs * 1.55);
  x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
  const base = fs * 1.12;
  x.font = fS; x.fillText('S', lead, base);
  x.font = fN; x.fillText('tyru', lead + wS + gap, base);
  // ngôi sao 4 cánh ngăn giữa hai lần lặp
  const cx = c.width - tail * 0.42, cy = base - fs * 0.3, R = fs * 0.27, k = R * 0.13;
  x.beginPath(); x.moveTo(cx, cy - R);
  x.quadraticCurveTo(cx + k, cy - k, cx + R, cy); x.quadraticCurveTo(cx + k, cy + k, cx, cy + R);
  x.quadraticCurveTo(cx - k, cy + k, cx - R, cy); x.quadraticCurveTo(cx - k, cy - k, cx, cy - R);
  x.fill();
  textAspect = c.width / c.height;
  textTex.dispose();
  textTex = new THREE.CanvasTexture(c);
  textTex.generateMipmaps = false;
  textTex.minFilter = THREE.LinearFilter;
  post.uniforms.uText.value = textTex;
}
Promise.all([document.fonts.load('400 100px Jost'), document.fonts.load('100px "Pinyon Script"')]).finally(buildText);
let TW = 320, TH = 180, heat = new Float32Array(TW * TH), bytes = new Uint8Array(TW * TH);
function makeTrailTex() {
  const t = new THREE.DataTexture(bytes, TW, TH, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
let trailTex = makeTrailTex();
const post = new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: {
    uScene: { value: rt.texture }, uBack: { value: rtB.texture }, uText: { value: null },
    uBand: { value: new THREE.Vector4() }, uSkew: { value: 0 }, uTrail: { value: trailTex },
    uRes: { value: new THREE.Vector2() }, uDpr: { value: r.getPixelRatio() }, uTime: { value: 0 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `
    uniform sampler2D uScene, uTrail, uBack, uText; uniform vec4 uBand; uniform float uSkew; uniform vec2 uRes; uniform float uDpr, uTime;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
    float b8(vec2 a){ return b2(.25 * a) * .0625 + b2(.5 * a) * .25 + b2(a); }
    float L(vec2 uv){
      vec4 q = texture2D(uScene, uv);
      float l = dot(q.rgb / max(q.a, .0001), vec3(.299, .587, .114));
      return l / (l + .32) * q.a;
    }
    void main(){
      float t = texture2D(uTrail, vec2(vUv.x, 1. - vUv.y)).r;
      t = t * t * (3. - 2. * t);
      float cs = 2. * uDpr;
      vec2 cell = floor(gl_FragCoord.xy / cs);
      // độ lệch cố định theo ô: t giảm dần thì chấm bò về đúng chỗ, không nhảy
      vec2 jit = (vec2(h(cell), h(cell.yx + 9.1)) - .5) * t * 130. * uDpr / uRes;
      vec2 uv = (cell + .5) * cs / uRes + jit;
      float a = texture2D(uScene, uv).a;
      vec2 e = 2.5 * cs / uRes;
      float l = L(uv);
      float avg = (L(uv + vec2(e.x, 0.)) + L(uv - vec2(e.x, 0.)) + L(uv + vec2(0., e.y)) + L(uv - vec2(0., e.y))) * .25;
      float lum = pow(clamp(l + (l - avg) * 1.7, 0., 1.), 1.3);
      float dens = a * clamp(.13 + lum * 1.15, 0., 1.);
      float th = mix(b8(cell) + .004, h(cell + 3.3), smoothstep(.02, .35, t));
      vec2 f = fract(gl_FragCoord.xy / cs) - .5;
      float on = step(.002, dens) * step(th, dens) * step(max(abs(f.x), abs(f.y)), .42);
      // 2 logo phía sau: cùng công thức chấm với logo chính, chỉ nhoè nhẹ
      float ba = 0., bl = 0.;
      for (int i = 0; i < 12; i++) {
        float fi = float(i), an = fi * 2.39996;
        vec2 p2 = uv + vec2(cos(an), sin(an)) * sqrt((fi + .5) / 12.) * 3.5 * uDpr / uRes;
        vec4 q = texture2D(uBack, p2);
        ba += q.a;
        float ql = dot(q.rgb / max(q.a, .0001), vec3(.299, .587, .114));
        bl += q.a * ql / (ql + .32);
      }
      ba /= 12.; bl /= 12.;
      float blum = pow(clamp(bl / max(ba, .0001) * 1.08, 0., 1.), 1.3);
      float bdens = ba * clamp(.13 + blum * 1.15, 0., 1.) * (1. - a);
      float bon = step(.01, bdens) * step(th, bdens) * step(max(abs(f.x), abs(f.y)), .42) * (1. - on);
      float al = on + bon * .88;
      // typo: uBand = (offset, bề rộng 1 lần lặp, mép dưới, chiều cao) theo px css
      vec2 px = uv * uRes / uDpr;
      float ty = (px.y - uBand.z) / uBand.w;
      float tx = (px.x + uBand.x - (ty - .5) * uBand.w * uSkew) / uBand.y;
      float ta = texture2D(uText, vec2(fract(tx), ty)).a * step(0., ty) * step(ty, 1.);
      float halo = a;
      for (int i = 0; i < 8; i++) {
        float an = float(i) * .7854;
        halo = max(halo, texture2D(uScene, uv + vec2(cos(an), sin(an)) * 11. * uDpr / uRes).a);
      }
      float tdens = ta * mix(.34, .72, clamp(ty * 1.35 - .12, 0., 1.)) * (1. - halo) * (1. - ba);
      float ton = step(.01, tdens) * step(th, tdens) * step(max(abs(f.x), abs(f.y)), .42) * (1. - on) * (1. - bon);
      al += ton * .92;
      gl_FragColor = vec4(vec3(.965, .894, .8) * al, al);
    }`
});
const postScene = new THREE.Scene();
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));
const postCam = new THREE.Camera();

let W = 0, H = 0;
function size() {
  W = intro.clientWidth; H = intro.clientHeight;
  r.setSize(W, H);
  const d = r.getPixelRatio();
  rt.setSize(W * d, H * d);
  rtB.setSize(Math.ceil(W * d / 1.5), Math.ceil(H * d / 1.5));
  post.uniforms.uRes.value.set(W * d, H * d);
  TH = Math.max(2, Math.round(TW * H / W));
  heat = new Float32Array(TW * TH); bytes = new Uint8Array(TW * TH);
  trailTex.dispose();
  trailTex = makeTrailTex();
  post.uniforms.uTrail.value = trailTex;
  cam.left = -W / 2; cam.right = W / 2; cam.top = H / 2; cam.bottom = -H / 2;
  cam.updateProjectionMatrix();
}
size();
addEventListener('resize', size);

const pivot = new THREE.Group();
scene.add(pivot);
for (const l of [key, fill, rim]) l.layers.enableAll();
// vị trí (theo tỉ lệ màn hình), cỡ (so với logo chính), tốc độ xoay
const backs = [
  { g: new THREE.Group(), x: -0.29, y: 0.17, s: 0.47, v: -0.55, tilt: 0.28, par: 40 },
  { g: new THREE.Group(), x: 0.3, y: -0.19, s: 0.38, v: 0.75, tilt: -0.34, par: 70 },
];
for (const b of backs) scene.add(b.g);
let mats = [], dots = null, unit = 2, ready = false;

new GLTFLoader().load('styru-logo.glb', (g) => {
  const m = g.scene;
  const box = new THREE.Box3().setFromObject(m);
  const c = box.getCenter(new THREE.Vector3());
  unit = box.getSize(new THREE.Vector3()).y;
  m.position.sub(c);
  const geos = [];
  m.updateMatrixWorld(true);
  m.traverse((o) => {
    if (!o.isMesh) return;
    o.material.transparent = true;
    o.material.side = THREE.DoubleSide;
    mats.push(o.material);
    geos.push(o);
  });

  const N = innerWidth < 800 ? 5000 : 11000;
  const sampler = new MeshSurfaceSampler(geos[0]).build();
  const home = new Float32Array(N * 3), far = new Float32Array(N * 3), seed = new Float32Array(N);
  const p = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    sampler.sample(p);
    p.applyMatrix4(geos[0].matrixWorld);
    home.set([p.x, p.y, p.z], i * 3);
    const a = Math.random() * Math.PI * 2, d = unit * (0.35 + Math.random() * 0.95);
    far.set([p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, p.z + (Math.random() - 0.5) * unit], i * 3);
    seed[i] = Math.random();
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(home, 3));
  bg.setAttribute('far', new THREE.BufferAttribute(far, 3));
  bg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  dots = new THREE.Points(bg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uT: { value: 0 }, uA: { value: 1 }, uTime: { value: 0 }, uSize: { value: 2.6 * r.getPixelRatio() } },
    vertexShader: `
      attribute vec3 far; attribute float seed;
      uniform float uT, uTime, uSize;
      void main(){
        float k = clamp(uT * 1.35 - seed * 0.35, 0., 1.);
        k = k * k * (3. - 2. * k);
        vec3 q = mix(far, position, k);
        q.xy += vec2(sin(uTime * .7 + seed * 40.), cos(uTime * .6 + seed * 70.)) * .035 * (1. - k);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.);
        gl_PointSize = uSize * (.7 + seed * .6);
      }`,
    fragmentShader: `
      uniform float uA;
      void main(){ gl_FragColor = vec4(.92, .78, .6, uA); }`
  }));
  pivot.add(m, dots);
  for (const b of backs) {
    const c = m.clone();
    c.traverse((o) => o.layers.set(1));
    b.g.add(c);
  }
  ready = true;
}, undefined, () => {
  intro.style.display = 'none';
});

// tương tác
let spin = 0, mx = 0, ry = 0, rx = 0, vy = 0.006, drag = false, px = 0, py = 0, moved = 0, my = 0;
let burstAt = -1e9, mouse = null, prev = null;
hit.addEventListener('pointerdown', (e) => {
  drag = true; moved = 0; px = e.clientX; py = e.clientY;
  hit.setPointerCapture(e.pointerId);
});
hit.addEventListener('pointerup', () => {
  if (drag && moved < 6 && performance.now() - burstAt > 2600) burstAt = performance.now();
  drag = false;
});
hit.addEventListener('pointercancel', () => { drag = false; });
addEventListener('pointermove', (e) => {
  const b = r.domElement.getBoundingClientRect();
  mouse = { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height };
  my = e.clientY / innerHeight - 0.5;
  mx = e.clientX / innerWidth - 0.5;
  if (!drag) return;
  moved += Math.abs(e.clientX - px) + Math.abs(e.clientY - py);
  vy = (e.clientX - px) * 0.008; ry += vy;
  rx = Math.max(-0.9, Math.min(0.9, rx + (e.clientY - py) * 0.006));
  px = e.clientX; py = e.clientY;
}, { passive: true });

function paintTrail(dt) {
  const fade = dt / (60 * 4.5); // khoảng 4,5 giây để lành hẳn
  for (let i = 0; i < heat.length; i++) if (heat[i] > 0) heat[i] = Math.max(0, heat[i] - fade);
  if (mouse && prev && !calm) {
    const x1 = mouse.x * TW, y1 = mouse.y * TH, x0 = prev.x * TW, y0 = prev.y * TH;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist > 0.3 && dist < TW) {
      const n = Math.ceil(dist / 4), R = TW * 0.055;
      for (let k = 1; k <= n; k++) {
        const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n;
        for (let j = Math.max(0, Math.floor(y - R)); j < Math.min(TH, y + R); j++)
          for (let i = Math.max(0, Math.floor(x - R)); i < Math.min(TW, x + R); i++) {
            const d = 1 - Math.hypot(i - x, j - y) / R;
            if (d <= 0) continue;
            const v = 0.9 * d * d * (3 - 2 * d), q = j * TW + i;
            if (v > heat[q]) heat[q] += (v - heat[q]) * 0.5;
          }
      }
    }
  }
  prev = mouse;
  for (let i = 0; i < heat.length; i++) bytes[i] = heat[i] * 255;
  trailTex.needsUpdate = true;
}

let visible = true;
new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(intro);

const ease = (x) => x * x * (3 - 2 * x);
let last = performance.now();
r.setAnimationLoop((now) => {
  const dt = Math.min(3, (now - last) / 16.67); last = now;
  if (!ready || !visible) return;

  let form = 1;
  const b = (now - burstAt) / 2400;
  if (!calm && b >= 0 && b < 1) form = b < 0.3 ? 1 - ease(b / 0.3) * 0.32 : 0.68 + ease((b - 0.3) / 0.7) * 0.32;
  const solid = ease(Math.max(0, Math.min(1, (form - 0.78) / 0.22)));
  for (const mt of mats) { mt.opacity = solid; mt.visible = solid > 0.01; mt.depthWrite = solid > 0.6; }
  dots.visible = solid < 0.995;
  dots.material.uniforms.uT.value = Math.min(1, form / 0.86);
  dots.material.uniforms.uA.value = 1 - solid;
  dots.material.uniforms.uTime.value = now / 1000;

  if (!drag) {
    vy += ((calm ? 0 : 0.006) - vy) * 0.025 * dt; ry += vy * dt;
    rx += ((calm ? 0 : my * 0.35) - rx) * 0.035 * dt;
  }
  const idle = calm ? 0 : Math.sin(now / 900);
  pivot.scale.setScalar(Math.min(H * 0.7, W * 0.95) / unit);
  pivot.position.set(0, idle * 8, 0);
  pivot.rotation.set(rx, ry, idle * 0.02);

  if (!calm) spin += 0.006 * dt;
  for (const b of backs) {
    b.g.scale.setScalar(Math.min(H * 0.7, W * 0.95) * b.s / unit);
    b.g.position.set(b.x * W - (calm ? 0 : mx * b.par), b.y * H + (calm ? 0 : my * b.par + Math.sin(now / 1300 + b.par) * 12), 0);
    b.g.rotation.set(0.15, spin * b.v + b.par, b.tilt);
  }

  const dScroll = Math.abs(scrollY - lastScroll); lastScroll = scrollY;
  boost = Math.min(55, boost * Math.pow(0.94, dt) + dScroll * 0.12 + (drag ? Math.abs(vy) * 14 : 0));
  if (!calm) textOff += (1.8 + boost) * dt;
  const bandH = Math.min(H * 0.92, W * 0.62);
  post.uniforms.uBand.value.set(textOff, bandH * textAspect, (H - bandH) / 2, bandH);
  post.uniforms.uSkew.value = calm ? 0 : Math.min(0.55, boost * 0.014);

  paintTrail(dt);
  post.uniforms.uTime.value = now / 1000;
  cam.layers.set(1);
  r.setRenderTarget(rtB);
  r.clear();
  r.render(scene, cam);
  cam.layers.set(0);
  r.setRenderTarget(rt);
  r.clear();
  r.render(scene, cam);
  r.setRenderTarget(null);
  r.render(postScene, postCam);
});
