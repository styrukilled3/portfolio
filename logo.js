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
const trail = document.createElement('canvas');
const tctx = trail.getContext('2d');
let trailTex = new THREE.CanvasTexture(trail);
const post = new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: {
    uScene: { value: rt.texture }, uTrail: { value: trailTex },
    uRes: { value: new THREE.Vector2() }, uDpr: { value: r.getPixelRatio() }, uTime: { value: 0 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `
    uniform sampler2D uScene, uTrail; uniform vec2 uRes; uniform float uDpr, uTime;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
    float b8(vec2 a){ return b2(.25 * a) * .0625 + b2(.5 * a) * .25 + b2(a); }
    void main(){
      float t = smoothstep(.04, .7, texture2D(uTrail, vUv).r);
      float cs = 3. * uDpr;
      vec2 cell = floor(gl_FragCoord.xy / cs);
      float tick = floor(uTime * 5.);
      vec2 jit = (vec2(h(cell + tick * .37), h(cell.yx + 9.1 + tick * .21)) - .5) * t * 120. * uDpr / uRes;
      vec4 s = texture2D(uScene, (cell + .5) * cs / uRes + jit);
      vec3 c = s.rgb / max(s.a, .0001);
      float lum = dot(c, vec3(.299, .587, .114));
      lum = pow(lum / (lum + .32), 1.35);
      float dens = s.a * clamp(.16 + lum * 1.12, 0., 1.);
      float th = mix(b8(cell) + .004, h(cell + 3.3), smoothstep(.05, .5, t));
      vec2 f = fract(gl_FragCoord.xy / cs) - .5;
      float on = step(.002, dens) * step(th, dens) * step(max(abs(f.x), abs(f.y)), .41);
      gl_FragColor = vec4(vec3(.965, .894, .8) * on, on);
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
  post.uniforms.uRes.value.set(W * d, H * d);
  trail.width = 320; trail.height = Math.max(2, Math.round(320 * H / W));
  trailTex.dispose();
  trailTex = new THREE.CanvasTexture(trail);
  post.uniforms.uTrail.value = trailTex;
  cam.left = -W / 2; cam.right = W / 2; cam.top = H / 2; cam.bottom = -H / 2;
  cam.updateProjectionMatrix();
}
size();
addEventListener('resize', size);

const pivot = new THREE.Group();
scene.add(pivot);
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
  ready = true;
}, undefined, () => {
  intro.style.display = 'none';
});

// tương tác
let ry = 0, rx = 0, vy = 0.006, drag = false, px = 0, py = 0, moved = 0, my = 0;
let born = null, burstAt = -1e9, mouse = null, prev = null;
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
  if (!drag) return;
  moved += Math.abs(e.clientX - px) + Math.abs(e.clientY - py);
  vy = (e.clientX - px) * 0.008; ry += vy;
  rx = Math.max(-0.9, Math.min(0.9, rx + (e.clientY - py) * 0.006));
  px = e.clientX; py = e.clientY;
}, { passive: true });

function paintTrail(dt) {
  const w = trail.width, h = trail.height;
  tctx.globalCompositeOperation = 'source-over';
  tctx.fillStyle = `rgba(0,0,0,${0.035 * dt})`;
  tctx.fillRect(0, 0, w, h);
  if (mouse && prev && !calm) {
    const x1 = mouse.x * w, y1 = mouse.y * h, x0 = prev.x * w, y0 = prev.y * h;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist > 0.3 && dist < w) {
      tctx.globalCompositeOperation = 'lighter';
      const n = Math.ceil(dist / 4), R = w * 0.055;
      const a = Math.min(0.5, 0.12 + dist * 0.02) / Math.sqrt(n);
      for (let i = 1; i <= n; i++) {
        const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
        const gr = tctx.createRadialGradient(x, y, 0, x, y, R);
        gr.addColorStop(0, `rgba(255,255,255,${a})`);
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        tctx.fillStyle = gr;
        tctx.fillRect(x - R, y - R, R * 2, R * 2);
      }
    }
  }
  prev = mouse;
  trailTex.needsUpdate = true;
}

let visible = true;
new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(intro);

const ease = (x) => x * x * (3 - 2 * x);
let last = performance.now();
r.setAnimationLoop((now) => {
  const dt = Math.min(3, (now - last) / 16.67); last = now;
  if (!ready || !visible) return;
  if (born === null) born = now;

  let form = calm ? 1 : Math.min(1, (now - born) / 2600);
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

  paintTrail(dt);
  post.uniforms.uTime.value = now / 1000;
  r.setRenderTarget(rt);
  r.clear();
  r.render(scene, cam);
  r.setRenderTarget(null);
  r.render(postScene, postCam);
});
