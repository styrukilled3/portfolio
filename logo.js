// Slide 1: logo 3D. Tụ từ hạt, kéo để xoay, bấm để vỡ, cuộn thì bay lên góc menu.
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
r.domElement.id = 'logo3d';
r.domElement.setAttribute('aria-hidden', 'true');
document.body.appendChild(r.domElement);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
const key = new THREE.DirectionalLight(0xe8f0ff, 2.6); key.position.set(-3, 3, 4); scene.add(key);
const fill = new THREE.DirectionalLight(0xffb8a0, 1.3); fill.position.set(4, -1, 2); scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 1.8); rim.position.set(0, 2, -4); scene.add(rim);

// camera trực giao theo pixel để đặt logo đúng vị trí trên màn hình
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -4000, 4000);
cam.position.z = 2000;
let W = 0, H = 0;
function size() {
  W = document.documentElement.clientWidth; H = innerHeight;
  r.setSize(W, H);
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
      void main(){ gl_FragColor = vec4(.965, .894, .8, uA); }`
  }));
  pivot.add(m, dots);
  ready = true;
}, undefined, () => {
  intro.style.display = 'none';
  r.domElement.remove();
});

// tương tác
let ry = 0, rx = 0, vy = 0, drag = false, px = 0, py = 0, moved = 0, mx = 0, my = 0;
let born = null, burstAt = -1e9;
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
  mx = e.clientX / W - 0.5; my = e.clientY / H - 0.5;
  if (!drag) return;
  moved += Math.abs(e.clientX - px) + Math.abs(e.clientY - py);
  vy = (e.clientX - px) * 0.008; ry += vy;
  rx = Math.max(-0.9, Math.min(0.9, rx + (e.clientY - py) * 0.006));
  px = e.clientX; py = e.clientY;
}, { passive: true });

const ease = (x) => x * x * (3 - 2 * x);
let last = performance.now();
r.setAnimationLoop((now) => {
  const dt = Math.min(3, (now - last) / 16.67); last = now;
  if (!ready) return;
  if (born === null) born = now;

  // độ tụ: 0 = hạt tản, 1 = đông thành kim loại
  let form = calm ? 1 : Math.min(1, (now - born) / 2600);
  const b = (now - burstAt) / 2400;
  if (!calm && b >= 0 && b < 1) form = b < 0.3 ? 1 - ease(b / 0.3) * 0.32 : 0.68 + ease((b - 0.3) / 0.7) * 0.32;
  const solid = ease(Math.max(0, Math.min(1, (form - 0.78) / 0.22)));
  for (const mt of mats) { mt.opacity = solid; mt.visible = solid > 0.01; mt.depthWrite = solid > 0.6; }
  dots.visible = solid < 0.995;
  dots.material.uniforms.uT.value = Math.min(1, form / 0.86);
  dots.material.uniforms.uA.value = 1 - solid;
  dots.material.uniforms.uTime.value = now / 1000;

  // cuộn: 0 = giữa màn hình, 1 = góc trái trên
  const s = ease(Math.max(0, Math.min(1, scrollY / (intro.offsetHeight * 0.92))));
  document.body.classList.toggle('docked', s > 0.97);
  hit.style.pointerEvents = s < 0.35 ? 'auto' : 'none';
  const pad = Math.min(60, Math.max(20, W * 0.031));
  const bigH = Math.min(H * 0.66, W * 0.95), smallH = 58;
  const h = bigH + (smallH - bigH) * s;
  const tx = (pad + 22 - W / 2) * s;
  const ty = (H / 2 - (pad + 18)) * s;

  if (!drag) {
    vy += (0 - vy) * 0.04 * dt; ry += vy * dt;
    const front = Math.round(ry / (Math.PI * 2)) * Math.PI * 2;
    if (Math.abs(vy) < 0.01) ry += (front + (calm ? 0 : mx * 0.7) - ry) * 0.025 * dt;
    rx += ((calm ? 0 : my * 0.45) - rx) * 0.035 * dt;
  }
  const idle = calm ? 0 : Math.sin(now / 900);
  pivot.scale.setScalar(h / unit);
  pivot.position.set(tx, ty + idle * 8 * (1 - s), 0);
  pivot.rotation.set(rx * (1 - s), ry * (1 - s) + s * Math.PI * 2, idle * 0.02 * (1 - s));
  r.render(scene, cam);
});
