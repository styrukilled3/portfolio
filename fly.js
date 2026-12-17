// Logo bay theo trang: rời slide 1 thì logo chấm này tiếp quản, cuộn tới đâu nó lượn tới chỗ trống của slide đó.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// chỗ đậu của từng slide: [x, y theo tỉ lệ màn hình, cỡ theo chiều cao màn hình]
const SPOTS = {
  desk: {
    intro: [.5, .5, .7], hero: [.735, .625, .2], orbit: [.068, .86, .19], work: [.77, .15, .15],
    process: [.875, .52, .22], about: [.91, .17, .16], contact: [.5, .19, .25],
  },
  mob: {
    intro: [.5, .5, .42], hero: [.84, .15, .12], orbit: [.13, .935, .085], work: [.87, .14, .1],
    process: [.87, .14, .1], about: [.87, .12, .1], contact: [.5, .595, .115],
  },
};

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const cv = document.createElement('canvas');
cv.setAttribute('aria-hidden', 'true');
cv.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:9;pointer-events:none';
document.body.appendChild(cv);

const ren = new THREE.WebGLRenderer({ canvas: cv, alpha: true });
const dpr = Math.min(2, devicePixelRatio || 1);
ren.setPixelRatio(dpr);
ren.setClearColor(0, 0);

const scene = new THREE.Scene(), pivot = new THREE.Group();
scene.add(pivot);
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -4000, 4000);
cam.position.z = 2000;

const U = { uFade: { value: 0 }, uCell: { value: 2 * dpr } };
// lượt 1 chỉ ghi độ sâu, để chấm mặt sau không lọt qua khe chấm mặt trước
const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
const dotMat = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide, transparent: true,
  vertexShader: `varying vec3 vN; void main(){ vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `
    uniform float uFade, uCell; varying vec3 vN;
    float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
    float b8(vec2 a){ return b2(.25 * a) * .0625 + b2(.5 * a) * .25 + b2(a); }
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      float d = max(dot(n, normalize(vec3(-.5, .6, .65))), 0.);
      float s = pow(max(dot(reflect(vec3(0., 0., -1.), n), normalize(vec3(.6, .2, .75))), 0.), 10.);
      float rim = pow(1. - abs(n.z), 2.);
      float lum = clamp(.16 + pow(d, 1.5) * .72 + s * .75 + rim * .5, 0., 1.);
      vec2 cell = floor(gl_FragCoord.xy / uCell);
      vec2 f = fract(gl_FragCoord.xy / uCell) - .5;
      if (lum < b8(cell) + .004 || h(cell + 3.3) > uFade || max(abs(f.x), abs(f.y)) > .43) discard;
      gl_FragColor = vec4(.965, .894, .8, 1.);
    }`,
});

// logo nhỏ cho dòng chữ chạy: render sẵn một vòng xoay 48 khung thành sprite
function makeSprite(model, size) {
  const N = 48, S = 96;
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  r.setSize(S, S, false);
  const sc = new THREE.Scene(), p = new THREE.Group(), o = model.clone();
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: dotMat.vertexShader,
    fragmentShader: `varying vec3 vN; void main(){
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      float d = max(dot(n, normalize(vec3(-.5, .6, .65))), 0.);
      vec3 c = mix(vec3(.85, .6, .48), vec3(.965, .894, .8), clamp(.35 + d, 0., 1.));
      gl_FragColor = vec4(c, 1.);
    }`,
  });
  o.traverse(x => { if (x.isMesh) x.material = mat; });
  p.add(o); sc.add(p);
  const h = size * .53, c = new THREE.OrthographicCamera(-h, h, h, -h, -size * 4, size * 4);
  const sheet = document.createElement('canvas');
  sheet.width = N * S; sheet.height = S;
  const x = sheet.getContext('2d');
  for (let i = 0; i < N; i++) {
    p.rotation.y = i / N * Math.PI * 2;
    r.render(sc, c);
    x.drawImage(r.domElement, i * S, 0);
  }
  r.dispose(); r.forceContextLoss(); mat.dispose();
  sheet.toBlob(b => {
    if (!b) return;
    const root = document.documentElement;
    root.style.setProperty('--lg', `url(${URL.createObjectURL(b)})`);
    root.classList.add('lg-ready');
  });
}

let unit = 2, ready = false;
new GLTFLoader().load('styru-logo.glb', g => {
  const m = g.scene, box = new THREE.Box3().setFromObject(m);
  unit = box.getSize(new THREE.Vector3()).y;
  m.position.sub(box.getCenter(new THREE.Vector3()));
  makeSprite(m, unit);
  const d = m.clone();
  m.traverse(o => { if (o.isMesh) { o.material = dotMat; o.renderOrder = 1; } });
  d.traverse(o => { if (o.isMesh) o.material = depthMat; });
  pivot.add(d, m);
  ready = true;
});

// slide 2 (desktop) có 2 chỗ đậu bám theo nội dung thật: bên phải chữ Styru, rồi trước bảng contact
function besideName() {
  const c = document.getElementById('hd'), r = c.getBoundingClientRect();
  const right = r.left + (+c.dataset.ink || r.width * .65);
  const room = r.right - right, size = Math.min(H * .28, room * 1.05);
  return [(right + room * .52) / W, (r.top + r.height * .53) / H, size / H];
}
function beforeInfo() {
  const r = document.querySelector('#hero .info').getBoundingClientRect(), size = H * .17;
  return [(r.left - size * .36 - 12) / W, (r.top + r.height / 2) / H, size / H];
}

let W = 0, H = 0, keys = [];
function measure() {
  W = document.documentElement.clientWidth; H = innerHeight;
  ren.setSize(W, H, false);
  cam.left = -W / 2; cam.right = W / 2; cam.top = H / 2; cam.bottom = -H / 2;
  cam.updateProjectionMatrix();
  const set = SPOTS[W < 800 ? 'mob' : 'desk'], max = document.documentElement.scrollHeight - H;
  keys = [];
  for (const id in set) {
    const el = document.getElementById(id);
    if (!el) continue;
    const top = el.getBoundingClientRect().top + scrollY;
    const at = Math.min(max, Math.max(0, top + (Math.min(el.offsetHeight, H) - H) / 2));
    if (id === 'hero' && set === SPOTS.desk) {
      const r = el.querySelector('.info').getBoundingClientRect();
      keys.push({ at, fn: besideName });
      keys.push({ at: at + Math.max(H * .2, r.top + scrollY + r.height / 2 - top - H * .62), fn: beforeInfo });
      continue;
    }
    keys.push({ at, v: set[id] });
  }
  keys.sort((a, b) => a.at - b.at);
}
measure();
addEventListener('resize', measure);
new ResizeObserver(measure).observe(document.body);

const ease = x => x * x * (3 - 2 * x);
const clamp01 = x => Math.min(1, Math.max(0, x));
function target(y) {
  let i = 0;
  while (i < keys.length - 2 && y > keys[i + 1].at) i++;
  const a = keys[i], b = keys[i + 1];
  const k = ease(clamp01(((y - a.at) / Math.max(1, b.at - a.at) - .2) / .7));
  const bow = a.fn && b.fn ? 0 : Math.sin(k * Math.PI) * (i % 2 ? -.09 : .09);   // lượn cong, không đi thẳng
  const p = a.fn ? a.fn() : a.v, q = b.fn ? b.fn() : b.v;
  return [p[0] + (q[0] - p[0]) * k + bow, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
}

let cur = null, ry = 0, rx = 0, vel = 0, lastY = scrollY, last = performance.now(), drawn = false;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(3, (now - last) / 16.7); last = now;
  if (!ready || keys.length < 2) return;
  const y = scrollY;
  vel += ((y - lastY) / dt - vel) * .12; lastY = y;
  U.uFade.value = ease(clamp01((y / H - .03) / .19));
  const t = target(y);
  if (!cur || U.uFade.value < .01) cur = t.slice();
  const e = calm ? 1 : 1 - Math.pow(.88, dt);
  for (let j = 0; j < 3; j++) cur[j] += (t[j] - cur[j]) * e;

  const rot = window.__logoRot;
  if (U.uFade.value < .5 && rot) { ry = rot.ry; rx = rot.rx; }
  else {
    if (!calm) ry += (.006 + Math.min(.12, Math.abs(vel) * .0022)) * dt;   // cuộn nhanh thì xoay nhanh
    rx += (0 - rx) * .04 * dt;
  }
  if (U.uFade.value < .005) {
    if (drawn) { ren.clear(); drawn = false; }
    return;
  }
  const size = cur[2] * H;
  U.uCell.value = (size > H * .4 ? 2 : 1.5) * dpr;
  pivot.scale.setScalar(size / unit);
  pivot.position.set((cur[0] - .5) * W, (.5 - cur[1]) * H + (calm ? 0 : Math.sin(now / 900) * size * .025), 0);
  pivot.rotation.set(rx, ry, calm ? 0 : Math.max(-.5, Math.min(.5, -vel * .006)));
  ren.render(scene, cam);
  drawn = true;
}
requestAnimationFrame(loop);
