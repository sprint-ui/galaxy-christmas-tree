// 星河圣诞树 · Galaxy Christmas Tree
// three.js 粒子 + MediaPipe 手势 + WebAudio 八音盒。全部本地运行，摄像头画面不出本机。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;
const H = 10;      // 树高
const RB = 4.9;    // 树底半径
const RIB_TURNS = 5.5; // 光带圈数
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
let seed = 20261225;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * rnd()); };
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ============================================================ 设置
// 手机 / 平板：触屏 + 小屏。手机上用竖屏布局、底部模式按钮、更轻的粒子量
const IS_MOBILE = (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) && Math.min(screen.width, screen.height) < 820;
const IN_WECHAT = /MicroMessenger/i.test(navigator.userAgent);
document.body.classList.toggle('m', IS_MOBILE);
const DEFAULTS = { title: 'Merry Christmas', to: '', wish: '愿你的冬天，有光也有星河', theme: 'emerald', density: IS_MOBILE ? '0.45' : '1', hand: 'right', v: 3 };
const settings = Object.assign({}, DEFAULTS, safeJSON(localStorage.getItem('galaxyTree.settings')));
if (settings.v !== 3) { if ((settings.v | 0) < 2) settings.theme = 'emerald'; settings.hand = 'right'; settings.v = 3; }  // v3 修正了左右手，旧的选择作废
function safeJSON(s) { try { return JSON.parse(s) || {}; } catch { return {}; } }
function saveSettings() { localStorage.setItem('galaxyTree.settings', JSON.stringify(settings)); }
const DENS = clamp(parseFloat(settings.density) || 1, 0.3, IS_MOBILE ? 0.6 : 2);  // 手机最多 0.6，防卡

const THEMES = {
  emerald: [[0.1, 0.95, 0.38], [0.02, 0.5, 0.22], [1.0, 0.72, 0.25]],
  ice:    [[0.78, 0.88, 1.0], [0.42, 0.62, 1.0], [1.0, 0.84, 0.55]],
  gold:   [[1.0, 0.84, 0.52], [1.0, 0.62, 0.28], [1.0, 0.98, 0.92]],
  aurora: [[0.35, 1.0, 0.78], [0.62, 0.42, 1.0], [1.0, 0.5, 0.8]],
  rose:   [[1.0, 0.66, 0.78], [1.0, 0.84, 0.6], [0.78, 0.6, 1.0]],
};

// ============================================================ 渲染器
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
let PR = Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.25 : 2);
renderer.setPixelRatio(PR);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 3000);
const composer = new EffectComposer(renderer);
composer.setPixelRatio(PR);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.62, 0.3, 0.34);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const U = {  // 共享 uniform
  uTime: { value: 0 },
  uPR: { value: PR },
  uSizeK: { value: 1 },
};
function updateSizeK() {
  U.uSizeK.value = (innerHeight * PR) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
}
updateSizeK();

const GLSL_NOISE = /* glsl */`
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<${IS_MOBILE ? 3 : 5};i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
`;

// ============================================================ 天空：星云 + 极光
const skyGroup = new THREE.Group();
scene.add(skyGroup);
const skyMat = new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, uAur: { value: 1 } },
  vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform float uTime, uAur; varying vec3 vDir;
    ${GLSL_NOISE}
    void main(){
      vec3 d = normalize(vDir); float e = d.y;
      vec2 az = normalize(d.xz + 1e-5);
      float a = atan(d.z, d.x + 1e-5);
      vec3 col = mix(vec3(0.004,0.006,0.018), vec3(0.010,0.016,0.045), smoothstep(-0.3, 0.12, e));
      col = mix(col, vec3(0.002,0.003,0.010), smoothstep(0.15, 0.95, e));
      col += vec3(0.020,0.032,0.085) * exp(-abs(e)*7.0);
      vec2 sp = vec2(az.x*2.2 + e*3.0, az.y*2.2 - e*2.4);
      float n1 = fbm(sp*1.4 + uTime*0.003);
      float n2 = fbm(sp*2.6 - 3.7);
      col += vec3(0.16,0.05,0.30)*pow(n1, 3.2)*0.4 + vec3(0.03,0.12,0.28)*pow(n2, 3.0)*0.32;
      float t = uTime*0.06;
      for (int i=0; i<2; i++){
        float fi = float(i);
        float base = 0.26 + fi*0.06 + 0.06*sin(a*2.0 + t*1.3 + fi*2.1) + 0.035*sin(a*5.0 - t*2.0 + fi*1.7);
        float hgt = e - base;
        float rays = 0.45 + 0.55*noise(az*26.0 + vec2(t*2.0, fi*9.0));
        rays *= 0.7 + 0.3*noise(az*80.0 + vec2(-t*3.0, fi));
        float curtain = smoothstep(-0.02, 0.015, hgt) * exp(-max(hgt,0.0)*(5.0+fi*2.0)) * rays;
        float mask = smoothstep(0.15, 0.85, 0.5+0.5*sin(a + fi*2.6 + t*0.35));
        vec3 ac = mix(vec3(0.10,1.0,0.60), vec3(0.55,0.22,1.0), clamp(hgt*5.5, 0.0, 1.0));
        ac = mix(ac, vec3(1.0,0.30,0.65), clamp(hgt*8.0-1.4, 0.0, 1.0)*0.6);
        col += ac * curtain * mask * 0.3 * uAur;
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
  side: THREE.BackSide, depthWrite: false,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 48, 32), skyMat);
sky.renderOrder = -10;
skyGroup.add(sky);

// 远处星空
{
  const N = 6000, pos = new Float32Array(N * 3), sz = new Float32Array(N), ph = new Float32Array(N), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = rnd() * 2 - 1, t = rnd() * TAU, s = Math.sqrt(1 - u * u);
    const R = 900;
    pos.set([Math.cos(t) * s * R, u * R, Math.sin(t) * s * R], i * 3);
    sz[i] = 1.2 + Math.pow(rnd(), 6) * 5;
    ph[i] = rnd() * 100;
    const c = pick([[1, 1, 1], [0.75, 0.85, 1], [1, 0.9, 0.75], [0.8, 0.8, 1]]);
    col.set(c, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uPR: U.uPR },
    vertexShader: /* glsl */`
      attribute float aSize, aPh; attribute vec3 aCol; uniform float uTime, uPR; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        float tw = 0.55 + 0.45*sin(uTime*(0.6+fract(aPh)*2.5) + aPh);
        vC = aCol * tw * smoothstep(-0.15, 0.1, normalize(position).y);
        gl_PointSize = aSize*uPR; }`,
    fragmentShader: /* glsl */`varying vec3 vC; void main(){ float d = length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor = vec4(vC*exp(-d*d*20.0), 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(g, m);
  stars.frustumCulled = false;
  skyGroup.add(stars);
}

// ============================================================ 银河盘（背景，一直在转）
const galaxyU = { uTime: U.uTime, uSizeK: U.uSizeK, uAngle: { value: 0 }, uBoost: { value: 0 }, uBright: { value: 0.23 } };
// 银河挂在树后面的深空里，核心正好对着树顶星；镜头转到哪，它就转到哪
const galaxyGroup = new THREE.Group();
galaxyGroup.rotation.order = 'YXZ';
scene.add(galaxyGroup);
const GAL_BACK = { dist: 44, y: 17, side: 21, tilt: 1.12, roll: -0.35 };
{
  const N = Math.round(70000 * DENS);
  const aG = new Float32Array(N * 3), aCol = new Float32Array(N * 3), aSize = new Float32Array(N), aT = new Float32Array(N * 2);
  const ARMS = 4;
  for (let i = 0; i < N; i++) {
    const u = rnd();
    let r, th, y, type = 0, c, s;
    if (u < 0.08) {            // 核心隆起
      type = 1;
      r = Math.abs(gauss()) * 2.8 + 0.3;
      th = rnd() * TAU;
      y = gauss() * 0.55 * Math.exp(-r / 4);
      c = mixc([1.0, 0.78, 0.5], [1.0, 0.95, 0.88], rnd());
      s = 0.1 + rnd() * 0.12;
    } else if (u < 0.095) {    // 星云团
      type = 2;
      r = 4 + Math.pow(rnd(), 0.8) * 42;
      const arm = Math.floor(rnd() * ARMS);
      th = arm * TAU / ARMS + Math.log(r / 3.5) * 2.3 + gauss() * 0.22;
      y = gauss() * 0.4;
      c = pick([[0.55, 0.22, 0.95], [0.22, 0.42, 1.0], [1.0, 0.3, 0.6], [0.2, 0.7, 0.9]]);
      s = 4 + rnd() * 8;
    } else {                   // 旋臂 + 盘面
      r = 3.5 - Math.log(1 - rnd() * 0.985) * 10;
      if (rnd() < 0.72) {
        const arm = Math.floor(rnd() * ARMS);
        th = arm * TAU / ARMS + Math.log(r / 3.5) * 2.3 + gauss() * (0.16 + 1.2 / r);
      } else th = rnd() * TAU;
      y = gauss() * 0.2 * (1 + r * 0.02);
      const t = clamp((r - 4) / 38, 0, 1);
      c = t < 0.5 ? mixc([1.0, 0.86, 0.7], [0.55, 0.75, 1.0], t * 2) : mixc([0.55, 0.75, 1.0], [0.72, 0.5, 1.0], t * 2 - 1);
      if (rnd() < 0.06) c = [1.0, 0.42, 0.68];
      s = 0.09 + Math.pow(rnd(), 4) * 0.3;
      if (rnd() < 0.03) { s = 0.4 + rnd() * 0.3; c = [0.85, 0.92, 1.0]; }
    }
    aG.set([r, th, y], i * 3); aCol.set(c, i * 3); aSize[i] = s; aT.set([type, rnd()], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(aG, 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(aCol, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
  g.setAttribute('aT', new THREE.BufferAttribute(aT, 2));
  const m = new THREE.ShaderMaterial({
    uniforms: galaxyU,
    vertexShader: /* glsl */`
      uniform float uTime, uSizeK, uAngle, uBoost, uBright;
      attribute vec3 aCol; attribute float aSize; attribute vec2 aT;
      varying vec3 vC; varying float vT;
      void main(){
        float r = position.x, th = position.y + uAngle;
        if (aT.x > 0.5 && aT.x < 1.5) th += uAngle * 1.6 * exp(-r/2.5);
        vec3 p = vec3(cos(th)*r, position.z, sin(th)*r);
        vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
        float tw = 0.6 + 0.4*sin(uTime*(0.7+aT.y*2.6) + aT.y*60.0);
        float fade = smoothstep(58.0, 28.0, r);
        vT = aT.x;
        float boost = 1.0 + uBoost*0.6;
        vC = aCol * (aT.x > 1.5 ? 0.05 : tw) * fade * boost * uBright;
        float psz = aSize*uSizeK/-mv.z;
        vC *= clamp(psz/1.2, 0.0, 1.0);
        gl_PointSize = clamp(psz, 1.0, 180.0);
      }`,
    fragmentShader: /* glsl */`varying vec3 vC; varying float vT;
      void main(){ float d = length(gl_PointCoord-0.5); if(d>0.5) discard;
        float a = vT > 1.5 ? exp(-d*d*9.0) : exp(-d*d*26.0);
        gl_FragColor = vec4(vC*a, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const gal = new THREE.Points(g, m);
  gal.frustumCulled = false;
  galaxyGroup.add(gal);
}

// 树底光池 + 涟漪
const groundU = { uTime: U.uTime, uPulse: { value: 0 }, uPulseR: { value: 0 }, uGlow: { value: 1 } };
{
  const m = new THREE.ShaderMaterial({
    uniforms: groundU,
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uPulse, uPulseR, uGlow; varying vec2 vUv;
      ${GLSL_NOISE}
      void main(){
        vec2 q = (vUv-0.5)*44.0; float r = length(q);
        vec3 col = vec3(1.0,0.78,0.48)*exp(-r*r*0.12)*0.16*uGlow + vec3(0.35,0.55,1.0)*exp(-r*0.3)*0.05;
        float v = 0.0;
        for (int k=0;k<3;k++){ float ph = fract(uTime*0.11 + float(k)/3.0); float rr = 1.2 + ph*15.0;
          v += exp(-pow((r-rr)*2.4, 2.0)) * (1.0-ph)*(1.0-ph); }
        v += exp(-pow((r-uPulseR)*1.6, 2.0)) * uPulse * 2.0;
        float g = hash(floor(q*14.0) + floor(uTime*6.0));
        v *= 0.35 + 1.3*step(0.62, g);
        col += vec3(0.55,0.78,1.0) * v * 0.32;
        col *= smoothstep(22.0, 10.0, r);
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), m);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.02;
  scene.add(plane);
}

// ============================================================ 主粒子：树 / 星河 / 文字 / 爱心
const tierF = (y) => (((y * 0.72 + 0.15) % 1) + 1) % 1;
function treeR(y) { return RB * Math.pow(Math.max(0, 1 - y / H), 0.92) * (1.14 - 0.52 * tierF(y)); }
const helixR = (y) => RB * (1 - y / H) * 1.16 + 0.2;
const N_BODY = Math.round(26000 * DENS), N_RIB = Math.round(3000 * DENS), N_ORN = 170, N_DUST = 320, N_TRUNK = 320, N_LIGHT = 480;
const N_MAIN = N_BODY + N_RIB + N_ORN + N_DUST + N_TRUNK + N_LIGHT;
const A = {
  tree: new Float32Array(N_MAIN * 3), gal: new Float32Array(N_MAIN * 3),
  text: new Float32Array(N_MAIN * 3), heart: new Float32Array(N_MAIN * 3),
  color: new Float32Array(N_MAIN * 3), r: new Float32Array(N_MAIN * 4), size: new Float32Array(N_MAIN),
};
const GAL_ARMS = 4;
const armTh = (r, arm) => arm * TAU / GAL_ARMS + Math.log(Math.max(r, 0.6) / 3.5) * 2.3;
function heartPt(edge) {
  const t = rnd() * TAU, s = edge ? 1 : Math.pow(rnd(), 0.32), k = 0.31;
  const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [x * k * s, 5.6 + y * k * s, gauss() * (edge ? 0.15 : 0.75) * (1.1 - s * 0.6)];
}
{
  let i = 0;
  const put = (arr, idx, v) => arr.set(v, idx * 3);
  // 树身
  for (let k = 0; k < N_BODY; k++, i++) {
    const y = H * 0.95 * (1 - Math.sqrt(rnd())) + 0.4;
    const Rm = treeR(y);
    let r, th, yy;
    const mode = rnd();
    if (mode < 0.45) {          // 枝条：一层层往下垂
      const nb = 9, tier = Math.floor(y * 0.72 + 0.15);
      th = (Math.floor(rnd() * nb) + tier * 0.5) * TAU / nb + gauss() * 0.06;
      r = Rm * Math.pow(rnd(), 0.55);
      yy = y - r * 0.24 + gauss() * 0.04;
    } else if (mode < 0.86) {   // 外轮廓：让树形一眼看得出来
      th = rnd() * TAU; r = Rm * (0.8 + 0.2 * rnd()); yy = y - r * 0.12 + gauss() * 0.05;
    } else {                    // 内部填充
      th = rnd() * TAU; r = Rm * Math.pow(rnd(), 0.6) * 0.8; yy = y + gauss() * 0.08;
    }
    put(A.tree, i, [Math.cos(th) * r, yy, Math.sin(th) * r]);
    const rr = rnd();
    A.r.set([rr, rnd() * TAU, 0, clamp(yy / H, 0, 1)], i * 4);
    A.size[i] = ((rr * 31.7) % 1) > 0.9 ? 0.15 + rnd() * 0.08 : 0.035 + Math.pow(rnd(), 3) * 0.08;
    // 星河位置
    let gr, gth, gy;
    if (rnd() < 0.16) { gr = Math.abs(gauss()) * 1.6 + 0.2; gth = rnd() * TAU; gy = gauss() * 0.35; }
    else { gr = 1.4 + Math.pow(rnd(), 1.35) * 20; gth = armTh(gr, Math.floor(rnd() * GAL_ARMS)) + gauss() * (0.15 + 0.6 / gr); gy = gauss() * 0.18 * (1 + gr * 0.04); }
    put(A.gal, i, [gr, gth, gy]);
    put(A.heart, i, heartPt(rnd() < 0.18));
    put(A.color, i, [1, 1, 1]);
  }
  // 螺旋光带
  for (let k = 0; k < N_RIB; k++, i++) {
    const u = (k + rnd() * 0.5) / N_RIB;
    const y = 0.25 + u * (H - 0.6);
    const r = helixR(y);
    const th = (y / H) * TAU * RIB_TURNS;
    const sp = 0.035;
    put(A.tree, i, [Math.cos(th) * r + gauss() * sp, y + gauss() * sp, Math.sin(th) * r + gauss() * sp]);
    A.r.set([rnd(), rnd() * TAU, 1, y / H], i * 4);
    A.size[i] = 0.06 + rnd() * 0.06;
    const arm = Math.floor(u * GAL_ARMS), au = (u * GAL_ARMS) % 1;
    const gr = 1.2 + au * 21;
    put(A.gal, i, [gr, armTh(gr, arm) + gauss() * 0.025, gauss() * 0.05]);
    put(A.heart, i, heartPt(true));
    put(A.color, i, [1, 1, 1]);
  }
  // 彩球
  const ORN = [[1.0, 0.12, 0.18], [1.0, 0.72, 0.25], [0.35, 0.72, 1.0], [0.15, 0.9, 0.45], [1.0, 0.38, 0.7], [0.95, 0.95, 1.0]];
  for (let k = 0; k < N_ORN; k++, i++) {
    const y = (H * 0.9) * (1 - Math.sqrt(rnd())) + 0.45;
    const th = rnd() * TAU, r = treeR(y) * (0.86 + rnd() * 0.1);
    put(A.tree, i, [Math.cos(th) * r, y - r * 0.16, Math.sin(th) * r]);
    A.r.set([rnd(), rnd() * TAU, 2, y / H], i * 4);
    A.size[i] = 0.17 + rnd() * 0.1;
    const gr = 2 + rnd() * 17;
    put(A.gal, i, [gr, rnd() * TAU, gauss() * 0.4]);
    put(A.heart, i, heartPt(false));
    put(A.color, i, pick(ORN));
  }
  // 树顶星尘
  for (let k = 0; k < N_DUST; k++, i++) {
    const v = [gauss() * 0.45, 10.3 + gauss() * 0.45, gauss() * 0.45];
    put(A.tree, i, v);
    A.r.set([rnd(), rnd() * TAU, 3, 0.985 + rnd() * 0.015], i * 4);
    A.size[i] = 0.05 + rnd() * 0.09;
    put(A.gal, i, [Math.abs(gauss()) * 0.9, rnd() * TAU, 1.0 + gauss() * 0.45]);
    put(A.heart, i, heartPt(true));
    put(A.color, i, pick([[1, 0.86, 0.55], [1, 1, 1], [0.8, 0.9, 1]]));
  }
  // 树干
  for (let k = 0; k < N_TRUNK; k++, i++) {
    const y = rnd() * 1.1, r = 0.42 * Math.sqrt(rnd()) * (1 - y * 0.3), th = rnd() * TAU;
    put(A.tree, i, [Math.cos(th) * r, y, Math.sin(th) * r]);
    A.r.set([rnd(), rnd() * TAU, 3, y / H], i * 4);
    A.size[i] = 0.06 + rnd() * 0.06;
    put(A.gal, i, [Math.abs(gauss()) * 1.2, rnd() * TAU, gauss() * 0.3]);
    put(A.heart, i, heartPt(false));
    put(A.color, i, mixc([0.55, 0.3, 0.12], [0.85, 0.55, 0.25], rnd()));
  }
  // 彩灯串：红黄蓝绿粉轮流闪
  const BULB = [[1, 0.18, 0.15], [1, 0.72, 0.18], [0.25, 0.55, 1], [0.3, 1, 0.4], [1, 0.35, 0.75]];
  for (let k = 0; k < N_LIGHT; k++, i++) {
    const u = (k + 0.5) / N_LIGHT;
    const y = 0.6 + u * (H - 1.6);
    const th = (y / H) * TAU * 4.5 + Math.PI;
    const r = treeR(y) * 0.97;
    put(A.tree, i, [Math.cos(th) * r, y - r * 0.12, Math.sin(th) * r]);
    A.r.set([rnd(), rnd() * TAU, 4, y / H], i * 4);
    A.size[i] = 0.1 + rnd() * 0.03;
    put(A.gal, i, [2 + rnd() * 18, rnd() * TAU, gauss() * 0.3]);
    put(A.heart, i, heartPt(true));
    put(A.color, i, BULB[k % BULB.length]);
  }
}

const mainU = {
  uTime: U.uTime, uSizeK: U.uSizeK,
  uIntro: { value: 0 }, uRot: { value: 0 }, uGal: galaxyU.uAngle, uFace: { value: 0 }, uBeat: { value: 0 },
  uW: { value: new THREE.Vector4(1, 0, 0, 0) },
  uHand: { value: new THREE.Vector3(0, -100, 0) }, uHandF: { value: 0 }, uWandR: { value: 1.6 },
  uC1: { value: new THREE.Vector3() }, uC2: { value: new THREE.Vector3() }, uC3: { value: new THREE.Vector3() },
};
const mainGeo = new THREE.BufferGeometry();
mainGeo.setAttribute('position', new THREE.BufferAttribute(A.tree, 3));
mainGeo.setAttribute('aGal', new THREE.BufferAttribute(A.gal, 3));
mainGeo.setAttribute('aText', new THREE.BufferAttribute(A.text, 3));
mainGeo.setAttribute('aHeart', new THREE.BufferAttribute(A.heart, 3));
mainGeo.setAttribute('aColor', new THREE.BufferAttribute(A.color, 3));
mainGeo.setAttribute('aR', new THREE.BufferAttribute(A.r, 4));
mainGeo.setAttribute('aSize', new THREE.BufferAttribute(A.size, 1));
const mainMat = new THREE.ShaderMaterial({
  uniforms: mainU,
  vertexShader: /* glsl */`
    uniform float uTime, uSizeK, uIntro, uRot, uGal, uFace, uBeat, uWandR, uHandF;
    uniform vec4 uW; uniform vec3 uHand, uC1, uC2, uC3;
    attribute vec3 aGal, aText, aHeart, aColor; attribute vec4 aR; attribute float aSize;
    varying vec3 vCol; varying float vA, vType, vGlint;
    vec3 rotY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
    void main(){
      float rnd = aR.x, ph = aR.y, type = aR.z, h = aR.w;
      bool isRib = type > 0.5 && type < 1.5;
      bool isOrn = type > 1.5 && type < 2.5;
      bool isLight = type > 3.5;
      // ---- 树（含开场：粒子从螺旋光带上喷出来）
      vec3 pT = position; pT.y += sin(uTime*1.3 + ph)*0.025;
      float yH = h*10.0;
      float hr = max(0.0, ${RB.toFixed(2)}*(1.0 - yH/10.0))*1.16 + 0.2;
      float hth = h*6.2831853*${RIB_TURNS.toFixed(2)};
      vec3 helix = vec3(cos(hth)*hr, yH, sin(hth)*hr);
      float front = uIntro*1.12;
      float rev = clamp((front - h)/0.10, 0.0, 1.0);
      float introA = isRib ? step(h, front) : smoothstep(0.0, 0.3, rev);
      if (!isRib) pT = mix(helix, pT, rev*rev*(3.0-2.0*rev));
      pT = rotY(pT, uRot);
      // ---- 星河
      float gr = aGal.x + sin(uTime*0.6 + ph)*0.12;
      float gth = aGal.y + uGal*(1.0 + 1.2*exp(-gr/2.0));
      vec3 pG = vec3(cos(gth)*gr, aGal.z + sin(uTime*0.8 + ph)*0.08, sin(gth)*gr);
      // ---- 文字 / 爱心（永远正对镜头）
      vec3 pX = rotY(aText + vec3(sin(uTime*0.9+ph), cos(uTime*0.7+ph*1.3), sin(uTime*0.8+ph*0.7))*0.035, uFace);
      vec3 hh = aHeart; float beat = 1.0 + 0.07*uBeat;
      hh.x *= beat; hh.y = 5.6 + (hh.y - 5.6)*beat;
      vec3 pH = rotY(hh, uFace);
      // ---- 错峰混合：每颗粒子出发时间不同
      vec4 w = pow(max(uW, vec4(0.0)), vec4(mix(0.55, 2.4, rnd)));
      w /= max(w.x + w.y + w.z + w.w, 1e-4);
      vec3 p = pT*w.x + pG*w.y + pX*w.z + pH*w.w;
      float mx = max(max(w.x, w.y), max(w.z, w.w));
      float bulge = smoothstep(0.0, 0.6, 1.0 - mx);
      vec3 o = vec3(p.x, 0.0, p.z); o /= (length(o) + 0.001);
      vec3 tg = vec3(-o.z, 0.0, o.x);
      p += (o*2.6 + tg*3.8 + vec3(0.0, sin(ph)*2.2, 0.0)) * bulge * (0.5 + rnd);
      // ---- 魔法棒：推开星尘
      vec3 dv = p - uHand; float dl = length(dv);
      float infl = uHandF * exp(-dl*dl/(uWandR*uWandR));
      p += dv/(dl + 0.001) * infl * 1.5;
      vec4 mv = modelViewMatrix*vec4(p, 1.0);
      gl_Position = projectionMatrix*mv;
      // ---- 颜色
      float sel = fract(rnd*7.13);
      vec3 base;
      if (type < 0.5) { base = mix(uC1, uC2, sel); if (fract(rnd*13.7) > 0.92) base = uC3; if (fract(rnd*17.3) > 0.975) base = vec3(1.0, 0.98, 0.92); }
      else if (isRib) base = mix(uC3, vec3(1.0), 0.22);
      else base = aColor;
      vec3 gcol = mix(vec3(1.0,0.8,0.55), mix(vec3(0.5,0.72,1.0), vec3(0.8,0.5,1.0), smoothstep(7.0,17.0,aGal.x)), smoothstep(1.0,6.0,aGal.x));
      if (type < 1.5) base = mix(base, gcol, w.y*0.6);
      base = mix(base, mix(vec3(1.0,0.16,0.4), vec3(1.0,0.5,0.72), sel*sel), w.w*0.92);
      base = mix(base, mix(vec3(1.0,0.84,0.52), vec3(0.92,0.96,1.0), sel), w.z*0.6);
      float tw = 0.55 + 0.45*sin(uTime*(1.2 + rnd*3.5) + ph*3.0);
      float glint = (type < 0.5 && fract(rnd*31.7) > 0.9) ? 1.0 : 0.0;
      float bright = mix(0.75, 1.25, tw);
      float head = smoothstep(0.05, 0.0, abs(front - h)) * (1.0 - step(1.0, uIntro));
      if (isRib) {
        float flow = pow(0.5 + 0.5*sin(h*95.0 - uTime*5.0), 6.0);
        bright = 0.3 + 1.9*flow*w.x + 0.7*(1.0 - w.x) + head*6.0;
      }
      if (isOrn) bright = 0.9 + 0.35*tw;
      if (isLight) bright = 0.2 + 2.0*pow(0.5 + 0.5*sin(h*48.0 - uTime*2.6 + rnd*1.2), 3.0);
      bright += uBeat * step(0.72, fract(rnd*9.1)) * 1.3;
      bright += infl*2.2 + bulge*0.5;
      float gain = dot(w, vec4(0.27, 0.5, 0.16, 0.2));
      if (isRib) gain = dot(w, vec4(0.55, 0.7, 0.25, 0.45));
      if (isOrn) gain = mix(0.55, 0.9, w.y);
      if (isLight) gain = 0.8;
      vCol = base*bright*gain;
      vA = introA; vType = type; vGlint = glint*tw;
      float s = aSize * (isOrn || isLight ? 1.0 : (0.7 + 0.5*tw)) * (1.0 + infl*1.3 + bulge*0.35);
      if (isRib) s *= 1.0 + head*2.5;
      float psz = s*uSizeK/-mv.z;
      vA *= clamp(psz/1.5, 0.0, 1.0);
      gl_PointSize = clamp(psz, 1.0, 120.0);
    }`,
  fragmentShader: /* glsl */`
    varying vec3 vCol; varying float vA, vType, vGlint;
    void main(){
      vec2 c = gl_PointCoord - 0.5; float d = length(c);
      if (d > 0.5) discard;
      if (vType > 1.5 && vType < 2.5) {
        float body = smoothstep(0.5, 0.40, d);
        vec2 q = c - vec2(-0.13, -0.14);
        float spec = exp(-dot(q,q)*160.0);
        float shade = 0.3 + 0.7*(1.0 - d*1.6);
        vec3 col = vCol*shade*body + vec3(1.0)*spec*0.9*body + vCol*exp(-d*d*10.0)*0.3;
        gl_FragColor = vec4(col, vA);
      } else {
        float g = exp(-d*d*64.0) + 0.25*exp(-d*d*12.0);
        float cr = exp(-abs(c.x)*55.0)*exp(-abs(c.y)*5.0) + exp(-abs(c.y)*55.0)*exp(-abs(c.x)*5.0);
        gl_FragColor = vec4(vCol*(g + cr*vGlint*0.9), vA);
      }
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});
const mainPts = new THREE.Points(mainGeo, mainMat);
mainPts.frustumCulled = false;
scene.add(mainPts);

function applyTheme() {
  const t = THEMES[settings.theme] || THEMES.ice;
  mainU.uC1.value.fromArray(t[0]); mainU.uC2.value.fromArray(t[1]); mainU.uC3.value.fromArray(t[2]);
}
applyTheme();

// 文字目标：把祝福写成星尘
let textPortrait = null;
function splitTwo(t) {
  const w = t.split(/\s+/); let best = 1, diff = Infinity;
  for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < diff) { diff = d; best = i; } }
  return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
}
async function buildTextTargets() {
  const title = (settings.title || 'Merry Christmas').trim() || 'Merry Christmas';
  const to = (settings.to || '').trim();
  const cjk = /[^\x00-\xff]/.test(title);
  // 手机竖屏：英文标题拆成两行写，字更大
  textPortrait = IS_MOBILE && innerHeight > innerWidth;
  const lines = textPortrait && !cjk && title.includes(' ') ? splitTwo(title) : [title];
  const W = lines.length > 1 ? 1000 : 1400, HH = lines.length > 1 ? 640 : 440;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = HH;
  const ctx = cv.getContext('2d');
  try { await document.fonts.load('160px GreatVibes'); } catch {}
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let fs = cjk ? 150 : 178;
  const setF = () => { ctx.font = cjk ? `700 ${fs}px "PingFang SC", sans-serif` : `${fs}px GreatVibes, cursive`; };
  setF();
  while (Math.max(...lines.map((l) => ctx.measureText(l).width)) > W * 0.92 && fs > 60) { fs -= 8; setF(); }
  if (lines.length > 1) {
    ctx.fillText(lines[0], W / 2, to ? 140 : 190);
    ctx.fillText(lines[1], W / 2, to ? 330 : 400);
    if (to) { ctx.font = '600 78px "PingFang SC", sans-serif'; ctx.fillText(to, W / 2, 530); }
  } else {
    ctx.fillText(title, W / 2, to ? 165 : 220);
    if (to) { ctx.font = '600 78px "PingFang SC", sans-serif'; ctx.fillText(to, W / 2, 345); }
  }
  const data = ctx.getImageData(0, 0, W, HH).data;
  const pts = [];
  for (let y = 0; y < HH; y += 3) for (let x = 0; x < W; x += 3) if (data[(y * W + x) * 4 + 3] > 120) pts.push(x, y);
  const n = pts.length / 2;
  const scale = 17 / 1400;
  for (let i = 0; i < N_MAIN; i++) {
    const j = Math.floor(Math.random() * n) * 2;
    A.text[i * 3] = (pts[j] - W / 2) * scale + (Math.random() - 0.5) * 0.04;
    A.text[i * 3 + 1] = 5.4 - (pts[j + 1] - HH / 2) * scale + (Math.random() - 0.5) * 0.04;
    A.text[i * 3 + 2] = (Math.random() - 0.5) * 0.35;
  }
  mainGeo.attributes.aText.needsUpdate = true;
}

// ============================================================ 树顶星 + 闪光
const glowMat = (color, k) => new THREE.ShaderMaterial({
  uniforms: { uA: { value: 0 }, uC: { value: new THREE.Color(...color) }, uK: { value: k } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: /* glsl */`uniform float uA, uK; uniform vec3 uC; varying vec2 vUv;
    void main(){ float r = length(vUv-0.5)*2.0; gl_FragColor = vec4(uC*(exp(-r*r*uK) + exp(-r*uK*0.6)*0.3)*uA*smoothstep(1.0,0.7,r), 1.0); }`,
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
});
const flash = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), glowMat([1, 0.92, 0.8], 9));
flash.renderOrder = 20;
scene.add(flash);

const starU = { uTime: U.uTime, uA: { value: 0 }, uBeat: mainU.uBeat };
const star = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), new THREE.ShaderMaterial({
  uniforms: starU,
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform float uTime, uA, uBeat; varying vec2 vUv;
    float ray(vec2 p, float ang, float len, float w){ vec2 d = vec2(cos(ang), sin(ang)); float along = abs(dot(p,d)); float across = abs(dot(p, vec2(-d.y,d.x)));
      return exp(-across*w) * exp(-along/len); }
    void main(){
      vec2 p = (vUv-0.5)*2.0; float r = length(p); float a = atan(p.x, p.y + 1e-4);
      float rs = 0.1 + 0.17*pow(abs(cos(2.5*a)), 5.0);
      float body = smoothstep(rs+0.012, rs-0.012, r);
      float glow = exp(-r*9.0)*1.2 + exp(-r*3.2)*0.35;
      float rot = uTime*0.15;
      float rays = ray(p, rot, 0.32, 70.0) + ray(p, rot+1.5708, 0.32, 70.0)
                 + 0.5*ray(p, rot+0.785, 0.16, 90.0) + 0.5*ray(p, rot+2.356, 0.16, 90.0);
      float pulse = 0.85 + 0.15*sin(uTime*2.3) + uBeat*0.3;
      vec3 col = vec3(1.0,0.86,0.5)*body*2.4 + vec3(1.0,0.9,0.7)*glow*pulse + vec3(1.0,0.92,0.75)*rays*pulse*1.4;
      gl_FragColor = vec4(clamp(col*uA*smoothstep(1.0,0.8,r), 0.0, 12.0), 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
}));
star.renderOrder = 10;
scene.add(star);

// ============================================================ 雪
{
  const N = Math.round(2600 * DENS);
  const p = new Float32Array(N * 3), s = new Float32Array(N);
  for (let i = 0; i < N; i++) { p.set([(rnd() - 0.5) * 80, rnd() * 34, (rnd() - 0.5) * 80], i * 3); s[i] = 0.06 + rnd() * 0.12; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSizeK: U.uSizeK },
    vertexShader: /* glsl */`uniform float uTime, uSizeK; attribute float aSize; varying float vA;
      void main(){ vec3 q = position; float sp = 0.6 + aSize*6.0;
        q.y = mod(q.y - uTime*sp, 34.0) - 2.0;
        q.x += sin(uTime*0.5 + position.z)*0.8; q.z += cos(uTime*0.4 + position.x)*0.6;
        vec4 mv = modelViewMatrix*vec4(q,1.0); gl_Position = projectionMatrix*mv;
        float psz = aSize*uSizeK/-mv.z; vA = clamp(psz/1.5,0.0,1.0)*0.55*smoothstep(-2.0,1.0,q.y);
        gl_PointSize = clamp(psz,1.0,40.0); }`,
    fragmentShader: /* glsl */`varying float vA; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor = vec4(vec3(0.85,0.9,1.0)*exp(-d*d*16.0)*vA, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const snow = new THREE.Points(g, m); snow.frustumCulled = false; scene.add(snow);
}

// ============================================================ 火花池：烟花 / 魔法棒拖尾 / 流星
const SP = 12000;
const sp = {
  pos: new Float32Array(SP * 3), vel: new Float32Array(SP * 3), col: new Float32Array(SP * 3),
  size: new Float32Array(SP), alpha: new Float32Array(SP), life: new Float32Array(SP), max: new Float32Array(SP),
  drag: new Float32Array(SP), grav: new Float32Array(SP), flick: new Float32Array(SP), head: 0,
};
const spGeo = new THREE.BufferGeometry();
spGeo.setAttribute('position', new THREE.BufferAttribute(sp.pos, 3).setUsage(THREE.DynamicDrawUsage));
spGeo.setAttribute('aCol', new THREE.BufferAttribute(sp.col, 3).setUsage(THREE.DynamicDrawUsage));
spGeo.setAttribute('aSize', new THREE.BufferAttribute(sp.size, 1).setUsage(THREE.DynamicDrawUsage));
spGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sp.alpha, 1).setUsage(THREE.DynamicDrawUsage));
const spPts = new THREE.Points(spGeo, new THREE.ShaderMaterial({
  uniforms: { uSizeK: U.uSizeK },
  vertexShader: /* glsl */`uniform float uSizeK; attribute vec3 aCol; attribute float aSize, aAlpha; varying vec3 vC;
    void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
      float psz = aSize*uSizeK/-mv.z; vC = aCol*aAlpha*clamp(psz/1.5,0.0,1.0); gl_PointSize = aAlpha > 0.0 ? clamp(psz,1.0,80.0) : 0.0; }`,
  fragmentShader: /* glsl */`varying vec3 vC; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor = vec4(vC*(exp(-d*d*24.0)+exp(-d*7.0)*0.25), 1.0); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
}));
spPts.frustumCulled = false;
scene.add(spPts);
function emit(x, y, z, vx, vy, vz, c, life, size, grav = -3, drag = 0.985, flick = 0) {
  const i = sp.head; sp.head = (sp.head + 1) % SP;
  sp.pos[i * 3] = x; sp.pos[i * 3 + 1] = y; sp.pos[i * 3 + 2] = z;
  sp.vel[i * 3] = vx; sp.vel[i * 3 + 1] = vy; sp.vel[i * 3 + 2] = vz;
  sp.col[i * 3] = c[0]; sp.col[i * 3 + 1] = c[1]; sp.col[i * 3 + 2] = c[2];
  sp.life[i] = life; sp.max[i] = life; sp.size[i] = size; sp.grav[i] = grav; sp.drag[i] = drag; sp.flick[i] = flick;
}
function updateSparks(dt) {
  for (let i = 0; i < SP; i++) {
    if (sp.life[i] <= 0) { sp.alpha[i] = 0; continue; }
    sp.life[i] -= dt;
    const dr = Math.pow(sp.drag[i], dt * 60);
    const j = i * 3;
    sp.vel[j] *= dr; sp.vel[j + 1] = sp.vel[j + 1] * dr + sp.grav[i] * dt; sp.vel[j + 2] *= dr;
    sp.pos[j] += sp.vel[j] * dt; sp.pos[j + 1] += sp.vel[j + 1] * dt; sp.pos[j + 2] += sp.vel[j + 2] * dt;
    const f = Math.max(0, sp.life[i] / sp.max[i]);
    let a = Math.pow(f, 1.3);
    if (sp.flick[i] > 0 && f < 0.6) a *= Math.random() < 0.5 ? 1.6 : 0.15;
    sp.alpha[i] = a;
  }
  for (const k of ['position', 'aCol', 'aSize', 'aAlpha']) spGeo.attributes[k].needsUpdate = true;
}

const FW_COLORS = [[1, 0.3, 0.35], [1, 0.8, 0.3], [0.4, 0.75, 1], [0.6, 1, 0.55], [1, 0.45, 0.85], [0.85, 0.6, 1], [1, 1, 1]];
const rockets = [];
function launch(opts = {}) {
  const yr = mode === 'galaxy' ? [6, 11] : [13, 18.5];
  rockets.push({
    x: opts.x ?? (Math.random() - 0.5) * 22, z: opts.z ?? -4 - Math.random() * 8, y: 0,
    ty: opts.y ?? lerp(yr[0], yr[1], Math.random()), vy: 22,
    pattern: opts.pattern || pick(['sphere', 'sphere', 'ring', 'double', 'willow']),
    c: opts.c || pick(FW_COLORS),
  });
}
function burst(x, y, z, pattern, c) {
  const c2 = pick(FW_COLORS);
  const n = pattern === 'willow' ? 260 : 320;
  const camRight = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const camUp = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  for (let i = 0; i < n; i++) {
    let vx, vy, vz, col = c, life = 1.6 + Math.random() * 0.8, grav = -2.6, drag = 0.975, size = 0.16;
    if (pattern === 'heart') {
      const t = (i / n) * TAU, k = 0.42;
      const hx = 16 * Math.sin(t) ** 3, hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const v = camRight.clone().multiplyScalar(hx * k).addScaledVector(camUp, hy * k);
      vx = v.x; vy = v.y; vz = v.z; col = [1, 0.35 + Math.random() * 0.2, 0.6]; grav = -0.8; drag = 0.965;
    } else if (pattern === 'ring') {
      const t = (i / n) * TAU, s = 8 + Math.random() * 0.6;
      const v = camRight.clone().multiplyScalar(Math.cos(t) * s).addScaledVector(camUp, Math.sin(t) * s * 0.55);
      vx = v.x; vy = v.y + Math.sin(t) * 2; vz = v.z + Math.random();
    } else {
      const u = Math.random() * 2 - 1, t = Math.random() * TAU, s = Math.sqrt(1 - u * u);
      let sp0 = 7 + Math.random() * 1.6;
      if (pattern === 'double' && i % 2) { sp0 *= 0.55; col = c2; }
      if (pattern === 'willow') { sp0 = 6 + Math.random(); col = [1, 0.78, 0.38]; life = 2.8 + Math.random(); grav = -3.6; drag = 0.962; size = 0.12; }
      vx = Math.cos(t) * s * sp0; vy = u * sp0; vz = Math.sin(t) * s * sp0;
    }
    emit(x, y, z, vx, vy, vz, col, life, size, grav, drag, 1);
  }
  emit(x, y, z, 0, 0, 0, [1, 1, 1], 0.25, 3.5, 0, 1, 0);
  groundU.uPulse.value = Math.max(groundU.uPulse.value, 0.5); groundU.uPulseR.value = 0.5;
  bloomKick = Math.max(bloomKick, 0.35);
  Sound.firework();
}
function updateRockets(dt) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.y += r.vy * dt; r.vy = Math.max(6, r.vy - 9 * dt);
    for (let k = 0; k < 3; k++) emit(r.x + (Math.random() - 0.5) * 0.08, r.y - k * 0.12, r.z, (Math.random() - 0.5) * 0.6, -2 - Math.random() * 2, (Math.random() - 0.5) * 0.6, [1, 0.8, 0.5], 0.5 + Math.random() * 0.3, 0.1, -1, 0.95);
    if (r.y >= r.ty) { burst(r.x, r.y, r.z, r.pattern, r.c); rockets.splice(i, 1); }
  }
}
let meteorT = 4;
const meteors = [];
function spawnMeteor() {
  const f = new THREE.Vector3(); camera.getWorldDirection(f);
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const D = 100 + Math.random() * 40;
  const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * D, halfW = halfH * camera.aspect;
  const side = Math.random() < 0.5 ? -1 : 1;
  const p = camera.position.clone().addScaledVector(f, D)
    .addScaledVector(right, side * halfW * (0.1 + Math.random() * 0.9))
    .addScaledVector(up, halfH * (0.35 + Math.random() * 0.6));
  const dir = right.clone().multiplyScalar(-side).addScaledVector(up, -(0.35 + Math.random() * 0.35)).normalize();
  meteors.push({ p, v: dir.multiplyScalar(halfW * (1.3 + Math.random() * 0.6)), life: 0.9 + Math.random() * 0.7, size: D * 0.0042 });
}
function meteorShower(n) { for (let k = 0; k < n; k++) setTimeout(spawnMeteor, 150 + k * (180 + Math.random() * 220)); }
function updateMeteors(dt) {
  if (introDone) meteorT -= dt;
  if (meteorT < 0) {
    meteorT = mode === 'galaxy' ? 0.5 + Math.random() * 1.2 : 1.8 + Math.random() * 3.5;
    spawnMeteor();
  }
  for (let i = meteors.length - 1; i >= 0; i--) {
    const m = meteors[i];
    m.life -= dt;
    const fade = Math.min(1, m.life * 2.5);
    for (let k = 0; k < 10; k++) {
      const t = k / 10;
      emit(m.p.x + m.v.x * dt * t, m.p.y + m.v.y * dt * t, m.p.z + m.v.z * dt * t, 0, 0, 0, [0.82, 0.9, 1], 0.5, m.size * fade, 0, 1, 0);
    }
    emit(m.p.x, m.p.y, m.p.z, 0, 0, 0, [1, 1, 1], 0.06, m.size * 2.6 * fade, 0, 1, 0);
    m.p.addScaledVector(m.v, dt);
    if (m.life <= 0) meteors.splice(i, 1);
  }
}

// ============================================================ 树下礼物盒
scene.add(new THREE.AmbientLight(0x8fa4d8, 0.55));
const giftKey = new THREE.DirectionalLight(0xcfe0ff, 1.1); giftKey.position.set(4, 9, 12); scene.add(giftKey);
const giftWarm = new THREE.PointLight(0xffc878, 26, 16, 1.6); giftWarm.position.set(0, 2.2, 2.5); scene.add(giftWarm);
const giftGroup = new THREE.Group();
scene.add(giftGroup);
const gifts = [];
{
  const PAPER = [0xc8102e, 0x1d4fbf, 0x0f7a3d, 0xe8e2d6, 0x6a2bb0, 0xd4a017, 0xb3135a, 0x14706e];
  const RIBBON = [0xf2c14e, 0xf2f2f2, 0xd62839];
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const torus = new THREE.TorusGeometry(0.17, 0.05, 10, 24);
  const N = 12;
  for (let i = 0; i < N; i++) {
    const w = 0.75 + Math.random() * 0.75, h = 0.55 + Math.random() * 0.75, d = 0.75 + Math.random() * 0.7;
    const paper = PAPER[i % PAPER.length];
    const rib = RIBBON[(i * 7) % RIBBON.length] === paper ? RIBBON[0] : RIBBON[(i * 7) % RIBBON.length];
    const pm = new THREE.MeshStandardMaterial({ color: paper, roughness: 0.42, metalness: 0.08, emissive: paper, emissiveIntensity: 0.1 });
    const rm = new THREE.MeshStandardMaterial({ color: rib, roughness: 0.25, metalness: 0.75, emissive: rib, emissiveIntensity: 0.18 });
    const g = new THREE.Group();
    const box = new THREE.Mesh(geo, pm); box.scale.set(w, h, d); g.add(box);
    const r1 = new THREE.Mesh(geo, rm); r1.scale.set(w * 1.02, h * 1.02, 0.14); g.add(r1);
    const r2 = new THREE.Mesh(geo, rm); r2.scale.set(0.14, h * 1.02, d * 1.02); g.add(r2);
    for (const sgn of [-1, 1]) {
      const loop = new THREE.Mesh(torus, rm);
      loop.position.set(sgn * 0.15, h / 2 + 0.13, 0); loop.rotation.set(0, Math.PI / 2, sgn * 0.5);
      g.add(loop);
    }
    // 均匀摆一圈，前面多放几个，镜头里看得见
    const a = (i / N) * TAU + (Math.random() - 0.5) * 0.35;
    const r = 3.9 + Math.random() * 2.1 + (Math.cos(a - Math.PI / 2) > 0.3 ? 0.4 : 0);
    g.userData = { home: new THREE.Vector3(Math.cos(a) * r, h / 2, Math.sin(a) * r), yaw: Math.random() * TAU, h, a0: a, gr: 10 + (i % 3) * 2.2 };
    g.scale.setScalar(0.001);
    giftGroup.add(g);
    gifts.push(g);
  }
}

// ============================================================ 回忆照片
const photoGroup = new THREE.Group();
scene.add(photoGroup);
// 捏出来的那张照片改用网页图层显示：不进泛光、按手机原生分辨率画，最清楚
const photoView = $('photoView');
let frontPhoto = null;
function photoLayer(p, front) {
  if (!!p.front === front) return;
  p.front = front;
  p.mesh.visible = !front;
  if (front) { frontPhoto = p; photoView.replaceChildren(p.mesh.material.map.image); photoView.style.display = 'block'; }
  else if (frontPhoto === p) { frontPhoto = null; photoView.style.display = 'none'; photoView.replaceChildren(); }
}
const pvA = new THREE.Vector3(), pvB = new THREE.Vector3(), pvR = new THREE.Vector3(), pvU = new THREE.Vector3();
function placePhotoView() {
  if (!frontPhoto) return;
  const m = frontPhoto.mesh, sc = m.scale.x;
  pvR.setFromMatrixColumn(camera.matrixWorld, 0); pvU.setFromMatrixColumn(camera.matrixWorld, 1);
  pvA.copy(m.position).project(camera);
  if (pvA.z > 1) { photoView.style.opacity = 0; return; }
  pvB.copy(m.position).addScaledVector(pvR, 0.5 * sc).project(camera);
  const cx = (pvA.x + 1) / 2 * innerWidth, cy = (1 - pvA.y) / 2 * innerHeight;
  const hw = Math.abs(pvB.x - pvA.x) / 2 * innerWidth, hh = hw * 600 / 512;
  photoView.style.opacity = 1;
  photoView.style.width = (hw * 2) + 'px'; photoView.style.height = (hh * 2) + 'px';
  photoView.style.transform = `translate(${cx - hw}px, ${cy - hh}px) rotate(${-(frontPhoto.rz || 0)}rad)`;
}
let photos = [];
let focusIdx = -1;
let userPhotos = [];
const CAPS = ['Our Christmas', 'First Snow', 'For You', 'Make a Wish', 'Jingle Bells', 'Galaxy Night', 'Sweet Moments', 'Forever'];
const DEFAULT_CARDS = [
  ['🎄', '#2a4fa0', '#7a3fb0'], ['⛄️', '#3a7fc0', '#1d3c7a'], ['🎁', '#b0305a', '#4a2a8a'], ['✨', '#5a3aa8', '#2a4a9a'],
  ['🦌', '#a0642a', '#3a2a6a'], ['🌌', '#1c3c8a', '#6a2aa0'], ['🍪', '#a0502a', '#5a2a6a'], ['💫', '#2a5aa8', '#8a2a8a'],
];
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function cardTexture(draw, caption) {
  const W = 512, Hh = 600, Q = IS_MOBILE ? 1.5 : 2;  // 贴图按 2 倍（手机 1.5 倍）画，放大看也清楚
  const cv = document.createElement('canvas'); cv.width = W * Q; cv.height = Hh * Q;
  const ctx = cv.getContext('2d'); ctx.scale(Q, Q);
  ctx.imageSmoothingQuality = 'high';
  roundRect(ctx, 4, 4, W - 8, Hh - 8, 26);
  const gg = ctx.createLinearGradient(0, 0, W, Hh); gg.addColorStop(0, '#fffaf0'); gg.addColorStop(1, '#efe4cf');
  ctx.fillStyle = gg; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = '#d9b46a'; ctx.stroke();
  ctx.save(); roundRect(ctx, 26, 26, W - 52, W - 52, 14); ctx.clip(); draw(ctx, 26, 26, W - 52); ctx.restore();
  ctx.fillStyle = '#7a5d2e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '48px GreatVibes, cursive';
  ctx.fillText(caption, W / 2, W + 20);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function defaultDraw([emoji, c1, c2]) {
  return (ctx, x, y, s) => {
    const g = ctx.createLinearGradient(x, y, x + s, y + s); g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.fillRect(x, y, s, s);
    for (let i = 0; i < 90; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.8})`; const r = Math.random() * 2.2; ctx.beginPath(); ctx.arc(x + Math.random() * s, y + Math.random() * s, r, 0, TAU); ctx.fill(); }
    const rg = ctx.createRadialGradient(x + s / 2, y + s / 2, 10, x + s / 2, y + s / 2, s * 0.5);
    rg.addColorStop(0, 'rgba(255,220,160,0.45)'); rg.addColorStop(1, 'rgba(255,220,160,0)');
    ctx.fillStyle = rg; ctx.fillRect(x, y, s, s);
    ctx.font = '210px "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(emoji, x + s / 2, y + s / 2 + 12);
  };
}
function imageDraw(img) {
  return (ctx, x, y, s) => {
    const k = Math.max(s / img.width, s / img.height);
    const w = img.width * k, h = img.height * k;
    ctx.drawImage(img, x + (s - w) / 2, y + (s - h) / 2, w, h);
  };
}
async function rebuildPhotos() {
  if (frontPhoto) photoLayer(frontPhoto, false);
  for (const p of photos) { p.mesh.removeFromParent(); p.mesh.material.map.dispose(); p.mesh.material.dispose(); }
  photos = []; focusIdx = -1;
  const geo = new THREE.PlaneGeometry(1, 600 / 512);
  const items = [];
  if (userPhotos.length) {
    for (let i = 0; i < userPhotos.length; i++) {
      const img = new Image(); img.src = userPhotos[i];
      try { await img.decode(); } catch { continue; }
      items.push(cardTexture(imageDraw(img), CAPS[i % CAPS.length]));
    }
  } else {
    DEFAULT_CARDS.forEach((d, i) => items.push(cardTexture(defaultDraw(d), CAPS[i])));
  }
  items.forEach((tex) => {
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false });
    mat.color.setScalar(0.52);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(0.001);
    photoGroup.add(mesh);
    photos.push({ mesh, tilt: (Math.random() - 0.5) * 0.25 });
  });
  renderThumbs();
}
// 聚焦照片外圈的金色星尘框
const frameU = { uTime: U.uTime, uSizeK: U.uSizeK, uA: { value: 0 } };
const frame = (() => {
  const N = 700, p = new Float32Array(N * 3), t = new Float32Array(N);
  const w = 0.55, h = 0.64;  // 比照片（0.5 × 0.586）稍大一圈，贴着照片边
  for (let i = 0; i < N; i++) {
    const u = i / N; t[i] = u;
    const per = 2 * (w + h) * 2; let d = u * per; let x, y;
    if (d < 2 * w) { x = -w + d; y = h; } else if ((d -= 2 * w) < 2 * h) { x = w; y = h - d; } else if ((d -= 2 * h) < 2 * w) { x = w - d; y = -h; } else { d -= 2 * w; x = -w; y = -h + d; }
    p.set([x + (Math.random() - 0.5) * 0.05, y + (Math.random() - 0.5) * 0.05, 0.01], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aU', new THREE.BufferAttribute(t, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: frameU,
    vertexShader: /* glsl */`uniform float uTime, uSizeK, uA; attribute float aU; varying float vB;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        vB = (0.35 + 1.6*pow(0.5+0.5*sin(aU*6.2831*4.0 - uTime*4.0), 8.0)) * uA;
        gl_PointSize = clamp(0.06*uSizeK/-mv.z*(1.0+vB*0.4), 1.0, 40.0); }`,
    fragmentShader: /* glsl */`varying float vB; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor = vec4(vec3(1.0,0.82,0.45)*exp(-d*d*20.0)*vB, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); return pts;
})();
function focusNext() {
  if (!photos.length) return;
  focusPhoto((focusIdx + 1) % photos.length);
}
function focusPhoto(i) {
  if (!photos[i] || i === focusIdx) return;
  focusIdx = i;
  Sound.chime();
  toast('🤏', '回 忆 浮 现');
  const p = photos[focusIdx].mesh.position;
  for (let i = 0; i < 80; i++) { const u = Math.random() * 2 - 1, t = Math.random() * TAU, s = Math.sqrt(1 - u * u); emit(p.x, p.y, p.z, Math.cos(t) * s * 3, u * 3, Math.sin(t) * s * 3, [1, 0.85, 0.5], 0.9, 0.08, 0, 0.94, 1); }
}
function unfocus() { focusIdx = -1; }

// IndexedDB 存照片
const DB = {
  db: null,
  open() { return new Promise((res) => { try { const rq = indexedDB.open('galaxyTree', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('kv'); rq.onsuccess = () => { this.db = rq.result; res(); }; rq.onerror = () => res(); } catch { res(); } }); },
  get(k) { return new Promise((res) => { if (!this.db) return res(undefined); const r = this.db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(undefined); }); },
  set(k, v) { return new Promise((res) => { if (!this.db) return res(); const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => res(); }); },
};

// ============================================================ 声音：八音盒 Jingle Bells（公版）+ 音效
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const MEL = [[76,1],[76,1],[76,2],[76,1],[76,1],[76,2],[76,1],[79,1],[72,1.5],[74,.5],[76,4],
  [77,1],[77,1],[77,1.5],[77,.5],[77,1],[76,1],[76,1],[76,.5],[76,.5],[76,1],[74,1],[74,1],[76,1],[74,2],[79,2],
  [76,1],[76,1],[76,2],[76,1],[76,1],[76,2],[76,1],[79,1],[72,1.5],[74,.5],[76,4],
  [77,1],[77,1],[77,1],[77,1],[77,1],[76,1],[76,1],[76,.5],[76,.5],[79,1],[79,1],[77,1],[74,1],[72,4],[0,4]];
const BASS = [48, 48, 48, 48, 41, 48, 43, 43, 48, 48, 48, 48, 41, 48, 43, 48, 0];
const CHORD = { 48: [60, 64, 67], 41: [57, 60, 65], 43: [59, 62, 67] };
// iPhone：静音键打开时网页声音默认被静音，切到「媒体播放」才响；还要在点按时 resume
function unlockAudio(ctx) {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  try {  // 老版本 iOS：放一段无声循环音频，把声音通道切成媒体播放
    const a = document.createElement('audio');
    a.setAttribute('playsinline', ''); a.loop = true; a.src = silentWav(); a.volume = 0.01;
    a.play().catch(() => {});
  } catch {}
  const resume = () => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); };
  resume();
  ['touchend', 'click', 'pointerup', 'keydown'].forEach((t) => addEventListener(t, resume, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
}
function silentWav() {
  const n = 4410, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 44100, true); v.setUint32(28, 88200, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  let bin = ''; const u8 = new Uint8Array(b); for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
  return 'data:audio/wav;base64,' + btoa(bin);
}
const Sound = {
  ctx: null, musicOn: true,
  init() {
    if (this.ctx) return;
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    unlockAudio(ctx);
    this.out = ctx.createDynamicsCompressor(); this.out.connect(ctx.destination);
    this.master = this.g(0.85, this.out);
    const rev = ctx.createConvolver(); const len = ctx.sampleRate * 3.2; const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    rev.buffer = ir; rev.connect(this.g(0.5, this.master)); this.rev = rev;
    this.music = this.g(0.5, this.master); this.music.connect(rev);
    this.sfx = this.g(0.9, this.master); this.sfx.connect(rev);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
  },
  g(v, dest) { const g = this.ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; },
  bell(freq, when, vol = 0.2, dur = 1.8, dest) {
    const ctx = this.ctx; dest = dest || this.music;
    const P = [[1, 1, 1], [2, 0.45, 0.6], [3.01, 0.22, 0.4], [4.2, 0.12, 0.3], [5.43, 0.06, 0.2]];
    for (const [ratio, amp, dk] of P) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq * ratio;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vol * amp, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur * dk);
      o.connect(g).connect(dest); o.start(when); o.stop(when + dur * dk + 0.05);
    }
  },
  noise(when, dur, vol, type, f0, f1, q = 1, dest) {
    const ctx = this.ctx; const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, when); f.frequency.exponentialRampToValueAtTime(f1, when + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vol, when + Math.min(0.02, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    s.connect(f).connect(g).connect(dest || this.sfx); s.start(when, Math.random()); s.stop(when + dur + 0.05);
  },
  tone(type, f0, f1, when, dur, vol, dest) {
    const ctx = this.ctx; const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, when); o.frequency.exponentialRampToValueAtTime(f1, when + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, when); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g).connect(dest || this.sfx); o.start(when); o.stop(when + dur + 0.05);
  },
  startMusic() {
    if (!this.ctx || this.timer) return;
    const beat = 0.5; let idx = 0, beatPos = 0, bar = 0, t = this.ctx.currentTime + 0.15;
    this.timer = setInterval(() => {
      const ctx = this.ctx;
      while (t < ctx.currentTime + 0.3) {
        const [m, d] = MEL[idx];
        if (beatPos % 4 === 0) {
          const b = BASS[bar % BASS.length];
          if (b) {
            this.bell(mtof(b), t, 0.13, 2.2); this.bell(mtof(b + 7), t + beat * 2, 0.08, 1.6);
            CHORD[b].forEach((c, k) => this.bell(mtof(c), t + 0.02 * k, 0.035, 2.4));
            for (const off of [1, 3]) this.noise(t + off * beat, 0.12, 0.05, 'highpass', 7000, 9000, 0.7, this.music);
          }
          bar++;
        }
        if (m) {
          this.bell(mtof(m + 12), t, 0.16, 1.9);
          const delay = Math.max(0, (t - ctx.currentTime) * 1000);
          setTimeout(() => { if (this.musicOn) onBeat(); }, delay);
        }
        t += d * beat; beatPos += d; idx = (idx + 1) % MEL.length;
        if (idx === 0) { beatPos = 0; bar = 0; }
      }
    }, 60);
  },
  setMusic(on) {
    this.musicOn = on;
    if (this.ctx) this.music.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.2);
  },
  explode() {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.noise(t, 1.6, 0.55, 'bandpass', 260, 3200, 0.8);
    this.noise(t + 0.05, 2.2, 0.25, 'lowpass', 1800, 120, 0.5);
    this.tone('sine', 95, 32, t, 1.0, 0.7);
    for (let i = 0; i < 12; i++) this.bell(1400 + Math.random() * 3000, t + 0.15 + Math.random() * 1.0, 0.04, 1.2, this.sfx);
  },
  gather() {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    [72, 76, 79, 84, 88, 91, 96, 100].forEach((m, i) => this.bell(mtof(m), t + i * 0.065, 0.09, 1.4, this.sfx));
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(800, t); f.frequency.exponentialRampToValueAtTime(6000, t + 0.8);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    s.connect(f).connect(g).connect(this.sfx); s.start(t); s.stop(t + 1);
  },
  firework() {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.noise(t, 0.35, 0.4, 'lowpass', 2500, 200, 0.7);
    this.tone('sine', 140, 45, t, 0.45, 0.35);
    for (let i = 0; i < 22; i++) this.noise(t + 0.25 + Math.random() * 1.1, 0.03, 0.05 + Math.random() * 0.04, 'highpass', 3000, 5000, 1);
  },
  chime() { if (!this.ctx) return; const t = this.ctx.currentTime; this.bell(mtof(88), t, 0.12, 1.6, this.sfx); this.bell(mtof(95), t + 0.09, 0.1, 2, this.sfx); },
  heart() { if (!this.ctx) return; const t = this.ctx.currentTime; [72, 76, 79, 84, 88].forEach((m, i) => this.bell(mtof(m), t + i * 0.11, 0.08, 2.4, this.sfx)); },
  text() { if (!this.ctx) return; const t = this.ctx.currentTime; [84, 79, 88, 91].forEach((m, i) => this.bell(mtof(m), t + i * 0.09, 0.08, 1.8, this.sfx)); },
};
function onBeat() {
  mainU.uBeat.value = 1;
  groundU.uPulse.value = Math.max(groundU.uPulse.value, 0.25); groundU.uPulseR.value = 0.6;
}

// ============================================================ 模式与镜头
const MODES = ['tree', 'galaxy', 'text', 'heart'];
let mode = 'tree';
const wTarget = [1, 0, 0, 0], wCur = [1, 0, 0, 0];
// fitW：画面比这个宽高比更窄（手机竖屏）时，镜头往后退，保证左右装得下
const CAM = {
  tree:   { dist: 23, el: 0.12, ty: 4.8, fitW: 1.05 },
  galaxy: { dist: 30, el: 0.62, ty: 0.5, fitW: 1.2 },
  text:   { dist: 21.5, el: 0.05, ty: 5.2, fitW: 0.8 },
  heart:  { dist: 21.5, el: 0.05, ty: 5.3, fitW: 1.2 },
};
const cam = { az: 0, userAz: 0, userEl: 0, handAz: 0, handEl: 0, zoom: 1, handZoom: 1, shake: 0, introDist: 0, introAz: 0, introEl: 0 };
let bloomKick = 0, flashA = 0, galSpin = 0.05, spinBoost = 0;
let introStart = null, introDone = false, introDoneAt = 0;
function setMode(m, quiet) {
  if (!introDone) return;
  if (m === mode) { if (m !== 'galaxy') unfocus(); return; }
  const prev = mode; mode = m;
  MODES.forEach((k, i) => wTarget[i] = k === m ? 1 : 0);
  if (m !== 'galaxy' || prev !== 'galaxy') unfocus();
  if (quiet) return;
  if (m === 'galaxy') {
    Sound.explode(); flashA = 1; bloomKick = 1.2; cam.shake = 0.6;
    spinBoost = 1.6; meteorShower(7);
    groundU.uPulse.value = 1; groundU.uPulseR.value = 0.5;
    toast('🖐', '星 河 爆 发');
  } else if (m === 'tree') {
    Sound.gather(); bloomKick = 0.6; flashA = 0.35;
    toast('✊', '星 辰 归 位');
  } else if (m === 'text') {
    Sound.text(); bloomKick = 0.6;
    toast('✌️', '写 给 你');
    setTimeout(() => { launch(); launch(); }, 900);
  } else if (m === 'heart') {
    Sound.heart(); bloomKick = 0.9; flashA = 0.4;
    toast('🫰', '把 星 河 给 你');
    setTimeout(() => { launch({ pattern: 'heart', x: -6 }); launch({ pattern: 'heart', x: 6 }); }, 700);
  }
  highlightGuide(m === 'tree' ? 'fist' : m === 'galaxy' ? 'open' : m === 'text' ? 'victory' : 'heart');
  syncModeBar();
}
function syncModeBar() {
  document.querySelectorAll('#modes .mb').forEach((b) => b.classList.toggle('active', b.dataset.m === mode));
}

// ============================================================ UI
let toastTimer = 0;
function toast(e, t) {
  $('toastE').textContent = e; $('toastT').textContent = t;
  $('toast').classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1400);
}
function highlightGuide(g) {
  document.querySelectorAll('#guide .g').forEach((el) => el.classList.toggle('active', el.dataset.g === g));
}
function applyTexts() {
  $('guideTitle').textContent = '手势魔法 · ' + ({ right: '右手', left: '左手', any: '双手' }[settings.hand] || '右手');
  $('titleText').textContent = settings.title || 'Merry Christmas';
  $('titleText').style.fontFamily = /[^\x00-\xff]/.test(settings.title || '') ? '"PingFang SC", sans-serif' : '';
  $('toText').textContent = settings.to || '';
  $('wishText').textContent = settings.wish || '';
}
function tickCountdown() {
  const now = Date.now();
  const bj = new Date(now + 8 * 3600e3);
  let y = bj.getUTCFullYear();
  const start = Date.UTC(y, 11, 24, 16), end = Date.UTC(y, 11, 25, 16);
  const el = $('countdown');
  if (now >= start && now < end) { el.innerHTML = '<div class="cell" style="padding:8px 14px"><b>🎄 今天就是圣诞节</b></div>'; return; }
  const target = now < start ? start : Date.UTC(y + 1, 11, 24, 16);
  let s = Math.floor((target - now) / 1000);
  const d = Math.floor(s / 86400); s %= 86400;
  const h = Math.floor(s / 3600); s %= 3600;
  const m = Math.floor(s / 60); s %= 60;
  const cell = (v, l) => `<div class="cell"><b>${String(v).padStart(2, '0')}</b><span>${l}</span></div>`;
  el.innerHTML = `<div class="lab">距圣诞</div>${cell(d, '天')}${cell(h, '时')}${cell(m, '分')}${cell(s, '秒')}`;
}
function renderThumbs() {
  $('thumbs').innerHTML = userPhotos.map((u) => `<img src="${u}">`).join('');
}
function bindPanel() {
  $('inTitle').value = settings.title; $('inTo').value = settings.to; $('inWish').value = settings.wish;
  $('inTheme').value = settings.theme; $('inDensity').value = settings.density;
  $('inHand').value = settings.hand || 'right';
  $('inHand').addEventListener('change', () => { settings.hand = $('inHand').value; saveSettings(); applyTexts(); toast('✋', settings.hand === 'right' ? '只 认 右 手' : settings.hand === 'left' ? '只 认 左 手' : '两 只 手 都 认'); });
  let tt = 0;
  const onText = () => {
    settings.title = $('inTitle').value.trim() || 'Merry Christmas';
    settings.to = $('inTo').value.trim(); settings.wish = $('inWish').value.trim();
    saveSettings(); applyTexts();
    clearTimeout(tt); tt = setTimeout(buildTextTargets, 300);
  };
  ['inTitle', 'inTo', 'inWish'].forEach((id) => $(id).addEventListener('input', onText));
  $('inTheme').addEventListener('change', () => { settings.theme = $('inTheme').value; saveSettings(); applyTheme(); });
  $('inDensity').addEventListener('change', () => { settings.density = $('inDensity').value; saveSettings(); toast('⚙', '刷 新 后 生 效'); });
  $('btnPanel').onclick = () => $('panel').classList.toggle('open');
  $('btnAdd').onclick = () => $('file').click();
  $('btnClear').onclick = async () => { userPhotos = []; await DB.set('photos', userPhotos); rebuildPhotos(); };
  $('file').addEventListener('change', async (e) => {
    const files = [...e.target.files].slice(0, 10);
    for (const f of files) {
      try {
        const url = URL.createObjectURL(f); const img = new Image(); img.src = url; await img.decode();
        const k = Math.min(1, 1280 / Math.max(img.width, img.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        userPhotos.push(cv.toDataURL('image/jpeg', 0.86)); URL.revokeObjectURL(url);
      } catch (err) { console.warn('照片读取失败', err); }
    }
    userPhotos = userPhotos.slice(-10);
    await DB.set('photos', userPhotos);
    e.target.value = '';
    rebuildPhotos();
  });
  $('btnMusic').onclick = () => toggleMusic();
  // 手机底部模式按钮
  document.querySelectorAll('#modes .mb').forEach((b) => b.addEventListener('click', () => {
    if (!introDone) return;
    const m = b.dataset.m;
    if (m === 'photo') focusNext();
    else if (m === 'fire') { launch(); setTimeout(launch, 250); highlightGuide('thumb'); }
    else setMode(m);
  }));
  // 点右下手势小窗：收起 / 展开画面
  $('cam').addEventListener('click', () => { if (IS_MOBILE) $('cam').classList.toggle('min'); });
  $('btnClean').onclick = () => setClean(true);
  $('btnShow').onclick = () => setClean(false);
  $('btnCam').onclick = () => { if (!handOn) startHands(); };
}
let idleTimer = 0;
addEventListener('mousemove', () => {
  document.body.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => document.body.classList.add('idle'), 2500);
});
function setClean(on) {
  document.body.classList.toggle('clean', on);
  if (on) toast('🙈', IS_MOBILE ? '点左下角恢复界面' : '按 H 或 Esc 恢复界面');
}
// 按钮文字：电脑显示长的，手机显示短的
function setBtn(id, icon, long, short) {
  $(id).innerHTML = `${icon}<span class="lg"> ${long}</span><span class="sh"> ${short || long}</span>`;
}
function toggleMusic() {
  Sound.setMusic(!Sound.musicOn);
  setBtn('btnMusic', '♪', Sound.musicOn ? '音乐' : '静音');
}

// ============================================================ 鼠标 / 键盘
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const wand = { pos: new THREE.Vector3(0, -100, 0), last: new THREE.Vector3(), active: false, mouseT: -10, handT: -10 };
const camTarget = new THREE.Vector3(0, 4.8, 0);
function screenToWorld(nx, ny, out) {
  ndc.set(nx * 2 - 1, -(ny * 2 - 1));
  raycaster.setFromCamera(ndc, camera);
  const n = new THREE.Vector3(); camera.getWorldDirection(n);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, camTarget);
  return raycaster.ray.intersectPlane(plane, out);
}
let dragging = false, lastX = 0, lastY = 0, downX = 0, downY = 0;
const mouse = { x: 0, y: 0 };
// 屏幕上这一点压着哪张照片（没压着返回 -1）。已经浮在眼前的那张不算
function hitPhoto(sx, sy) {
  let best = -1, bd = Infinity;
  pvR.setFromMatrixColumn(camera.matrixWorld, 0);
  photos.forEach((p, i) => {
    const sc = p.mesh.scale.x;
    if (i === focusIdx || p.front || sc < 0.05) return;
    pvA.copy(p.mesh.position).project(camera);
    if (pvA.z > 1) return;
    pvB.copy(p.mesh.position).addScaledVector(pvR, 0.5 * sc).project(camera);
    const cx = (pvA.x + 1) / 2 * innerWidth, cy = (1 - pvA.y) / 2 * innerHeight;
    const hw = Math.max(Math.abs(pvB.x - pvA.x) / 2 * innerWidth * 1.15, 34), hh = Math.max(hw * 600 / 512, 40);
    const dx = (sx - cx) / hw, dy = (sy - cy) / hh, d = dx * dx + dy * dy;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && d < bd) { bd = d; best = i; }
  });
  return best;
}
// 触屏：单指拖动旋转，双指捏合缩放，轻点放烟花
const touches = new Map();
let pinchD0 = 0, pinchZ0 = 1, tapStart = null, lastTouchT = -10;
const pinchDist = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
function fireAt(cx, cy) {
  if (!introDone) return;
  const p = new THREE.Vector3(); screenToWorld(cx / innerWidth, cy / innerHeight, p);
  launch({ x: p.x, z: p.z - 2, y: Math.max(6, p.y) });
}
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { pinchD0 = pinchDist(); pinchZ0 = cam.zoom; dragging = false; tapStart = null; }
    else if (touches.size === 1) tapStart = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (touches.size > 1) return;
  }
  dragging = true; lastX = downX = e.clientX; lastY = downY = e.clientY;
  try { canvas.setPointerCapture(e.pointerId); } catch {}
});
const endTouch = (e) => {
  if (e.pointerType !== 'touch') return;
  touches.delete(e.pointerId);
  if (e.type === 'pointerup' && tapStart && touches.size === 0 && performance.now() - tapStart.t < 280 && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) < 12) {
    const h = introDone ? hitPhoto(e.clientX, e.clientY) : -1;
    if (h >= 0) focusPhoto(h); else fireAt(e.clientX, e.clientY);
    lastTouchT = performance.now();
  }
  if (touches.size === 0) tapStart = null;
  if (touches.size === 1) { const [p] = touches.values(); lastX = p.x; lastY = p.y; dragging = true; }
};
canvas.addEventListener('pointerup', (e) => {
  dragging = false;
  if (e.pointerType === 'mouse' && introDone && Math.hypot(e.clientX - downX, e.clientY - downY) < 5) {
    const h = hitPhoto(e.clientX, e.clientY);
    if (h >= 0) focusPhoto(h);
  }
  endTouch(e);
});
canvas.addEventListener('pointercancel', (e) => { dragging = false; endTouch(e); });
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { if (pinchD0 > 0) cam.zoom = clamp(pinchZ0 * pinchD0 / Math.max(10, pinchDist()), 0.45, 1.9); return; }
    if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) > 12) tapStart = null;
  }
  if (dragging) {
    cam.userAz -= (e.clientX - lastX) * 0.005;
    cam.userEl = clamp(cam.userEl + (e.clientY - lastY) * 0.003, -0.3, 0.9);
    lastX = e.clientX; lastY = e.clientY;
  } else if (introDone) {
    screenToWorld(e.clientX / innerWidth, e.clientY / innerHeight, wand.pos);
    if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; }
    wand.mouseT = time;
  }
});
canvas.addEventListener('wheel', (e) => { cam.zoom = clamp(cam.zoom * Math.exp(e.deltaY * 0.001), 0.45, 1.9); e.preventDefault(); }, { passive: false });
canvas.addEventListener('dblclick', (e) => {
  if (!introDone || performance.now() - lastTouchT < 800) return;
  const p = new THREE.Vector3(); screenToWorld(e.clientX / innerWidth, e.clientY / innerHeight, p);
  launch({ x: p.x, z: p.z - 2, y: Math.max(6, p.y) });
});
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === '1') setMode('tree');
  else if (k === '2') setMode('galaxy');
  else if (k === '3') setMode('text');
  else if (k === '4') setMode('heart');
  else if (k === '5' || k === 'f') { launch(); setTimeout(launch, 250); highlightGuide('thumb'); }
  else if (k === 'p') { if (introDone) focusNext(); }
  else if (k === 'h') setClean(!document.body.classList.contains('clean'));
  else if (k === 'm') toggleMusic();
  else if (k === 'escape') { if (document.body.classList.contains('clean')) setClean(false); else unfocus(); }
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  updateSizeK();
  if (IS_MOBILE && textPortrait !== null && textPortrait !== (innerHeight > innerWidth)) buildTextTargets();
});

// ============================================================ 手势（MediaPipe Hands，本机识别）
let handOn = false, handLm = null;
const aimEl = $('aim');
const video = $('video'), hctx = $('handCanvas').getContext('2d');
const HC = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
const GNAME = { fist: '✊ 握拳', open: '🖐 张开', pinch: '🤏 捏合', point: '☝️ 魔法棒', victory: '✌️ 比耶', heart: '🫰 比心', thumb: '👍 点赞', none: '…' };
const gest = { cand: 'none', count: 0, cur: 'none', lastSeen: -10, palm: null, scale: 0.2, thumbT: 0 };
// 魔法棒光标（屏幕 0~1 坐标）。摄像头中间一块就能指满整个屏幕，手不用伸到画面边上
const AIM_GAIN = IS_MOBILE ? 1.2 : 1.4;
const aim = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, handT: -10, pinch: false };
let hoverNow = -1, hoverIdx = -1, hoverT = -10;  // hoverNow 这一帧指着的；hoverIdx 多留 0.6 秒，给「指着→捏」过渡用
// 张开手掌时，星河跟着手转：拧手腕（像转旋钮）、手在空中画圈、手掌往左右侧过去
const spin = { on: false, t: 0, roll: 0, cx: 0, cy: 0, phi: null, pend: 0, vel: 0, yawS: 0, yawV: 0 };
function trackSpin(lm, world, arV, scale) {
  const X = (k) => (1 - lm[k].x) * arV, Y = (k) => lm[k].y;  // 镜像后：和你自己看到的方向一致
  const roll = Math.atan2(Y(9) - Y(0), X(9) - X(0));
  const cx = (X(0) + X(5) + X(17)) / 3, cy = (Y(0) + Y(5) + Y(17)) / 3;
  if (!spin.on) {
    Object.assign(spin, { on: true, t: time, roll, cx, cy, phi: null, vel: 0, yawS: 0, yawV: 0 });
    return;
  }
  const ddt = Math.max(1 / 60, time - spin.t); spin.t = time;
  let d = 0;
  // ① 拧手腕：手掌在画面里转了多少，星河跟着转（放大 1.6 倍，转半圈不用拧到底）
  const dr = wrapA(roll - spin.roll) * 0.6;
  spin.roll = wrapA(spin.roll + dr);
  if (Math.abs(dr) > 0.006) d += dr * 1.6;
  // ② 手画圈：围着手最近一段时间的中心转了多少角度，星河就转多少
  const k = 1 - Math.exp(-ddt / 0.9);
  spin.cx += (cx - spin.cx) * k; spin.cy += (cy - spin.cy) * k;
  const rx = cx - spin.cx, ry = cy - spin.cy;
  if (Math.hypot(rx, ry) > Math.max(0.03, scale * 0.3)) {
    const phi = Math.atan2(ry, rx);
    if (spin.phi !== null) { const dp = wrapA(phi - spin.phi); if (Math.abs(dp) < 1.2) d += dp; }
    spin.phi = phi;
  } else spin.phi = null;
  // ③ 手掌侧过去（不再正对镜头）：往哪边侧，星河就往哪边一直转，侧得越多转得越快
  if (world) {
    const [iL, iR] = X(5) < X(17) ? [5, 17] : [17, 5];
    const dz = world[iL].z - world[iR].z;
    const span = Math.hypot(world[5].x - world[17].x, world[5].y - world[17].y, dz) + 1e-6;
    spin.yawS += (dz / span - spin.yawS) * 0.4;
    const a = Math.abs(spin.yawS);
    spin.yawV = a > 0.38 ? -Math.sign(spin.yawS) * Math.min(1, (a - 0.38) / 0.4) * 2.4 : 0;
  }
  spin.pend += d;
  spin.vel = lerp(spin.vel, d / ddt, 0.35);
}
function endSpin() {
  if (!spin.on) return;
  spin.on = false; spin.phi = null; spin.yawV = 0;
  if (Math.abs(spin.vel) > 0.8) spinBoost = clamp(-spin.vel * 0.7, -2.5, 2.5);  // 甩一下松手，星河带着惯性继续转
  spin.vel = 0;
}
function setCamState(txt, cls) { $('camState').textContent = txt; $('camDot').className = 'dot ' + (cls || ''); }
// 带进度下载（手势模型 + 识别引擎约 22MB，国内网络可能要等一会）
async function fetchProgress(url, onP) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('下载失败 ' + r.status);
  const total = +r.headers.get('content-length') || 0;
  if (!r.body || !total) { const b = await r.arrayBuffer(); onP(1); return b; }
  const reader = r.body.getReader(); const parts = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onP(got / total); }
  const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out.buffer;
}
function camHint(html) { $('camOff').innerHTML = html; $('camOff').style.display = html ? '' : 'none'; }
let handDelegate = 'GPU', handErr = 0, handFileset = null, handModel = null;
const handOpts = (delegate) => ({
  baseOptions: { modelAssetBuffer: new Uint8Array(handModel), delegate },
  runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
});
async function startHands() {
  if (handOn) return;
  handOn = true;
  setBtn('btnCam', '✋', '手势开启中', '加载中');
  setCamState('正在打开摄像头…', 'wait');
  camHint('正在打开<br>摄像头…');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: IS_MOBILE ? { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } } : { width: 640, height: 480, facingMode: 'user' },
      audio: false });
    video.muted = true; video.srcObject = stream; await video.play();
    if (video.videoHeight > video.videoWidth) { $('handCanvas').width = 240; $('handCanvas').height = 320; }
    setCamState('正在加载手势模型…', 'wait');
    const base = new URL('./lib/', location.href).href;
    let pW = 0, pM = 0;
    const show = () => { const pct = Math.round((pW * 14.7 + pM * 7.8) / 22.5 * 100); camHint(`加载手势模型<br>${pct}%`); setCamState(`加载手势模型 ${pct}%`, 'wait'); };
    show();
    const [, model] = await Promise.all([
      fetchProgress(base + 'mediapipe/vision_wasm_internal.wasm', (p) => { pW = p; show(); }),  // 先下好，后面引擎直接读缓存
      fetchProgress(base + 'hand_landmarker.task', (p) => { pM = p; show(); }),
    ]);
    handModel = model;
    camHint('启动识别…');
    const { FilesetResolver, HandLandmarker } = await import('./lib/mediapipe/vision_bundle.mjs');
    handFileset = await FilesetResolver.forVisionTasks(base + 'mediapipe');
    // 手机用 CPU：iPhone 上 GPU 版容易和画面抢显卡、出错
    handDelegate = IS_MOBILE ? 'CPU' : 'GPU';
    try { handLm = await HandLandmarker.createFromOptions(handFileset, handOpts(handDelegate)); }
    catch (e) { console.warn('手势 ' + handDelegate + ' 失败，换一种', e); handDelegate = handDelegate === 'GPU' ? 'CPU' : 'GPU'; handLm = await HandLandmarker.createFromOptions(handFileset, handOpts(handDelegate)); }
    window.HandLandmarker = HandLandmarker;
    camHint('');
    setCamState('举起手试试', 'on');
    setBtn('btnCam', '✋', '手势已开', '已开');
    if (IS_MOBILE) toast('✋', '举 起 右 手 试 试');
  } catch (err) {
    console.error(err);
    handOn = false;
    setBtn('btnCam', '✋', '开启手势', '手势');
    const denied = err && err.name === 'NotAllowedError';
    const msg = location.protocol === 'file:' ? '请双击「启动圣诞树.command」打开'
      : IN_WECHAT ? '微信里开不了摄像头<br>点右上角 ··· 用浏览器打开'
      : IS_MOBILE ? (denied ? '摄像头被拒绝<br>可在设置里允许' : '手势没开成<br>点「手势」重试')
      : denied ? '摄像头被拒绝，可在地址栏重新允许' : '手势启动失败，用键盘鼠标也能玩';
    if (IS_MOBILE) toast('📷', IN_WECHAT ? '微信里开不了摄像头' : denied ? '摄像头被拒绝了' : '手势没开成，点按钮也能玩');
    setCamState('未开启', '');
    camHint(msg);
  }
}
function segCross(a, b, c, d) {
  const o = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
function classify(lm) {
  const d = (a, b) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y, (lm[a].z - lm[b].z) * 0.6);
  const scale = d(0, 9) + 1e-6;
  const ext = (tip, pip) => d(tip, 0) > d(pip, 0) * 1.12;
  const idx = ext(8, 6), mid = ext(12, 10), rin = ext(16, 14), pin = ext(20, 18);
  const folded = !idx && !mid && !rin && !pin;
  const thumbUp = d(4, 5) > scale * 0.62 && lm[4].y < lm[5].y - scale * 0.35 && d(4, 8) > scale * 0.5;
  const pinch = d(4, 8) < scale * 0.32 && d(8, 0) > scale * 0.85;
  // 单手比心：中指无名指小指收起，拇指尖搭在食指中段、和食指交叉，位置偏高
  const others = !mid && !rin && !pin;
  const thumbOnIndex = Math.min(d(4, 6), d(4, 7)) < scale * 0.32 && d(4, 7) < d(4, 8) * 0.95;
  const crossed = segCross(lm[2], lm[4], lm[5], lm[8]) || segCross(lm[3], lm[4], lm[6], lm[8]);
  const thumbHigh = lm[4].y < lm[6].y + scale * 0.12;
  const fingerHeart = others && thumbHigh && d(8, 0) > scale * 0.75 && (crossed || thumbOnIndex);
  let g = 'none';
  if (folded && thumbUp) g = 'thumb';
  else if (fingerHeart) g = 'heart';
  else if (pinch) g = 'pinch';
  else if (folded) g = 'fist';
  else if (idx && mid && rin && pin) g = 'open';
  else if (idx && mid && !rin && !pin) g = 'victory';
  else if (idx && !mid && !rin && !pin) g = 'point';
  return { g, scale };
}
function drawHands(hands) {
  const W = hctx.canvas.width, Hh = hctx.canvas.height;
  hctx.clearRect(0, 0, W, Hh);
  // 在用的那只手画金色，被忽略的手画成淡灰
  for (const { lm, on } of hands) {
    hctx.lineWidth = on ? 2 : 1.2;
    hctx.strokeStyle = on ? 'rgba(246,216,138,0.9)' : 'rgba(160,170,200,0.28)';
    hctx.shadowColor = '#f6d88a'; hctx.shadowBlur = on ? 8 : 0;
    hctx.beginPath();
    for (const [a, b] of HC) { hctx.moveTo(lm[a].x * W, lm[a].y * Hh); hctx.lineTo(lm[b].x * W, lm[b].y * Hh); }
    hctx.stroke();
    for (let i = 0; i < 21; i++) {
      const tip = [4, 8, 12, 16, 20].includes(i);
      hctx.fillStyle = !on ? 'rgba(160,170,200,0.3)' : tip ? '#fff' : 'rgba(170,210,255,0.9)';
      hctx.beginPath(); hctx.arc(lm[i].x * W, lm[i].y * Hh, tip ? 3.5 : 2, 0, TAU); hctx.fill();
    }
  }
  hctx.shadowBlur = 0;
}
let handNext = 0, handBusy = false;
function updateHands(dt) {
  if (!handLm || handBusy || video.readyState < 2 || !video.videoWidth) return;
  const now = performance.now();
  if (now < handNext) return;
  handNext = now + (IS_MOBILE ? 66 : 30);  // 手机每秒识别约 15 次，电脑约 30 次
  let res;
  try { res = handLm.detectForVideo(video, now); handErr = 0; }
  catch (e) {
    if (++handErr === 1) console.warn('手势识别出错', e);
    if (handErr === 15 && handDelegate === 'GPU' && window.HandLandmarker) {  // GPU 一直出错就换 CPU
      handBusy = true; handDelegate = 'CPU';
      window.HandLandmarker.createFromOptions(handFileset, handOpts('CPU')).then((h) => { handLm = h; handErr = 0; }).finally(() => { handBusy = false; });
    }
    return;
  }
  processHands(res, dt);
}
function processHands(res, dt) {
  // 只认指定的那只手（默认右手）。
  // 实测：喂没镜像的原始画面时，MediaPipe 说 Left 就是你的左手、Right 就是右手（之前反过来，右手没反应）。
  const all = res.landmarks || [];
  const hd = res.handedness || res.handednesses || [];
  const want = settings.hand || 'right';
  const tagged = all.map((lm, i) => {
    const cat = (hd[i] && hd[i][0]) || {};
    const side = cat.categoryName === 'Left' ? 'left' : cat.categoryName === 'Right' ? 'right' : '?';
    return { lm, side, score: cat.score || 0, world: (res.worldLandmarks || [])[i] };
  });
  const usable = want === 'any' ? tagged : tagged.filter((h) => h.side === want).sort((a, b) => b.score - a.score);
  const hands = usable.map((h) => h.lm);
  const world = usable.length ? usable[0].world : null;
  drawHands(tagged.map((h) => ({ lm: h.lm, on: usable.length > 0 && h.lm === hands[0] })));
  if (!hands.length) {
    if (tagged.length) $('gestureNow').textContent = want === 'right' ? '只认右手' : want === 'left' ? '只认左手' : '';
    if (time - gest.lastSeen > 0.4) { gest.cur = 'none'; gest.cand = 'none'; gest.count = 0; $('gestureNow').textContent = ''; }
    endSpin();
    return;
  }
  gest.lastSeen = time;
  const primary = hands[0];
  // 竖屏摄像头画面：判断手势前把 x 按宽高比换算，手指距离才和电脑横屏一样
  const ar = (video.videoWidth / video.videoHeight) / (4 / 3);
  const c = classify(Math.abs(ar - 1) > 0.02 ? primary.map((p) => ({ x: p.x * ar, y: p.y, z: p.z * ar })) : primary);
  const g = c.g;
  gest.scale = c.scale;
  // 掌心（镜像后：手往右，画面往右）
  const px = 1 - (primary[0].x + primary[5].x + primary[17].x) / 3, py = (primary[0].y + primary[5].y + primary[17].y) / 3;
  gest.palm = { x: px, y: py };
  // 张开手掌 + 星河：星河跟着手转
  if (g === 'open' && mode === 'galaxy' && introDone) trackSpin(primary, world, (video.videoWidth / video.videoHeight) || 4 / 3, c.scale);
  else if (g !== 'none') endSpin();
  // 食指尖 → 魔法棒光标；捏的时候用两指中间，捏下去光标不跳
  if (g === 'point' || g === 'pinch') {
    const tx = g === 'point' ? primary[8].x : (primary[4].x + primary[8].x) / 2;
    const ty = g === 'point' ? primary[8].y : (primary[4].y + primary[8].y) / 2;
    aim.tx = clamp(0.5 + (0.5 - tx) * AIM_GAIN, 0, 1);
    aim.ty = clamp(0.5 + (ty - 0.5) * AIM_GAIN, 0, 1);
    if (time - aim.handT > 0.5) { aim.x = aim.tx; aim.y = aim.ty; }  // 刚伸出来：光标直接到位
    aim.handT = time; aim.pinch = g === 'pinch';
  }
  // 防抖：连续 4 帧一致才算
  if (g === gest.cand) gest.count++; else { gest.cand = g; gest.count = 1; }
  if (gest.count >= 4 && g !== gest.cur) {
    gest.cur = g;
    onGesture(g);
  }
  $('gestureNow').textContent = (GNAME[gest.cur] || '') + (spin.on && (Math.abs(spin.vel) > 0.4 || spin.yawV) ? ' · 跟手转' : '');
}
function onGesture(g) {
  if (g === 'none') return;
  highlightGuide(g);
  if (!introDone) return;
  if (g === 'fist') setMode('tree');
  else if (g === 'open') {  // 张开手：照片放回星河
    if (focusIdx >= 0) { unfocus(); if (mode === 'galaxy') toast('🖐', '照 片 回 到 星 河'); }
    setMode('galaxy');
  }
  else if (g === 'victory') setMode('text');
  else if (g === 'heart') setMode('heart');
  else if (g === 'pinch') {  // 食指指着哪张，捏一下就看哪张；没指着就按顺序来一张
    const h = time - hoverT < 0.6 ? hoverIdx : -1;
    if (h >= 0) focusPhoto(h); else focusNext();
  }
  else if (g === 'thumb') { launch(); gest.thumbT = time; }
}

// ============================================================ 开场 + 主循环
let time = 0, last = performance.now();
const tmpV = new THREE.Vector3(), fwd = new THREE.Vector3();
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const INTRO_DUR = 6.8;
function startIntro() {
  introStart = time;
  cam.introDist = 12; cam.introAz = -0.9; cam.introEl = 0.18;
}
function updateIntro() {
  if (introStart === null) { mainU.uIntro.value = 0; starU.uA.value = 0; return; }
  const t = (time - introStart) / INTRO_DUR;
  const e = ease(clamp(t, 0, 1));
  mainU.uIntro.value = e;
  const k = 1 - e;
  cam.introDist = 12 * k; cam.introAz = -0.9 * k; cam.introEl = 0.18 * k;
  if (t >= 1 && !introDone) {
    introDone = true; introDoneAt = time;
    mainU.uIntro.value = 1;
    flashA = 1; bloomKick = 1.4;
    groundU.uPulse.value = 1; groundU.uPulseR.value = 0.5;
    $('title').classList.add('on'); $('titleText').classList.add('show');
    Sound.startMusic();
    setTimeout(() => launch({ x: -8 }), 500); setTimeout(() => launch({ x: 8 }), 1100);
    Sound.chime();
  }
}
// 手机自动降分辨率：连续 2 秒低于 40 帧就把像素比往下调一档
const perf = { t: 0, n: 0 };
function setPR(v) {
  PR = v; U.uPR.value = v;
  renderer.setPixelRatio(v); composer.setPixelRatio(v);
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  updateSizeK();
}
function adaptPerf(rawDt) {
  if (!IS_MOBILE || !introDone) return;
  perf.t += rawDt; perf.n++;
  if (perf.t < 2) return;
  const fps = perf.n / perf.t; perf.t = 0; perf.n = 0;
  if (fps < 40 && PR > 0.76) setPR(Math.max(0.75, PR - 0.25));
}
function frameLoop(now) {
  adaptPerf((now - last) / 1000);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  U.uTime.value = time;

  updateIntro();
  updateHands(dt);
  if (gest.cur === 'thumb' && time - gest.thumbT > 1.0) { launch(); gest.thumbT = time; }

  // 模式权重：线性推进，交给 shader 错峰
  const spd = mode === 'galaxy' ? 1 / 1.1 : 1 / 1.7;
  for (let i = 0; i < 4; i++) {
    const d = wTarget[i] - wCur[i];
    wCur[i] += Math.sign(d) * Math.min(Math.abs(d), spd * dt);
  }
  mainU.uW.value.set(...wCur);
  const ws = wCur.reduce((a, b) => a + b, 0) || 1;
  const wn = wCur.map((v) => v / ws);
  const blend = (key) => MODES.reduce((s, m, i) => s + CAM[m][key] * wn[i], 0);

  // 张开手掌：手靠近镜头 = 拉近。左右上下的移动现在交给「星河跟手转」，视角不跟着晃
  if (gest.cur === 'open' && gest.palm) cam.handZoom = damp(cam.handZoom, clamp(0.2 / gest.scale, 0.65, 1.35), 2, dt);
  else if (time - gest.lastSeen > 2) cam.handZoom = damp(cam.handZoom, 1, 1, dt);
  cam.handAz = damp(cam.handAz, 0, 1, dt); cam.handEl = damp(cam.handEl, 0, 1, dt);
  const aspectK = IS_MOBILE ? Math.max(1, blend('fitW') / camera.aspect) : Math.max(1, 1.45 / camera.aspect);
  const dist = (blend('dist') * cam.zoom * cam.handZoom + cam.introDist) * aspectK;
  const el = clamp(blend('el') + cam.userEl + cam.handEl + cam.introEl, -0.25, 1.35);
  const az = cam.userAz + cam.handAz + cam.introAz;
  camTarget.set(0, blend('ty'), 0);
  camera.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist).add(camTarget);
  if (cam.shake > 0.001) { camera.position.x += (Math.random() - 0.5) * cam.shake; camera.position.y += (Math.random() - 0.5) * cam.shake; cam.shake *= Math.exp(-dt * 5); }
  camera.lookAt(camTarget);
  camera.updateMatrixWorld();
  mainU.uFace.value = az;
  skyGroup.position.copy(camera.position);
  galaxyGroup.position.set(-Math.sin(az) * GAL_BACK.dist + Math.cos(az) * GAL_BACK.side, GAL_BACK.y, -Math.cos(az) * GAL_BACK.dist - Math.sin(az) * GAL_BACK.side);
  galaxyGroup.rotation.set(GAL_BACK.tilt, az, GAL_BACK.roll);

  // 旋转
  mainU.uRot.value += dt * 0.22;
  spinBoost = damp(spinBoost, 0, 0.6, dt);
  const handAim = introDone && time - aim.handT < 0.35;
  // 平时星河慢慢转；手在转它时自己转得更慢，好跟手；伸食指指照片时几乎停下，好瞄
  galSpin = damp(galSpin, handAim ? 0.05 : mode === 'galaxy' ? (spin.on ? 0.25 : 0.5) : 0.045, 1.5, dt);
  galaxyU.uAngle.value -= dt * (galSpin + spinBoost);
  const take = spin.pend * (1 - Math.exp(-dt * 18));  // 识别 30 次/秒，这里摊到每一帧，转起来不一顿一顿
  spin.pend -= take;
  galaxyU.uAngle.value += take + spin.yawV * dt;
  galaxyU.uBoost.value = damp(galaxyU.uBoost.value, mode === 'galaxy' ? 1 : 0, 2, dt);
  groundU.uGlow.value = damp(groundU.uGlow.value, mode === 'tree' ? 1 : 0.4, 2, dt);

  // 魔法棒光标：指到哪张照片，那张亮起来放大，捏一下就看它
  if (handAim) {
    const ka = 1 - Math.exp(-dt * 16);
    aim.x += (aim.tx - aim.x) * ka; aim.y += (aim.ty - aim.y) * ka;
    if (gest.cur === 'point') { screenToWorld(aim.x, aim.y, wand.pos); wand.handT = time; }
  }
  const mouseAim = !handAim && introDone && !dragging && time - wand.mouseT < 0.5;
  hoverNow = handAim ? hitPhoto(aim.x * innerWidth, aim.y * innerHeight) : mouseAim ? hitPhoto(mouse.x, mouse.y) : -1;
  if (hoverNow >= 0) { hoverIdx = hoverNow; hoverT = time; }
  aimEl.style.opacity = handAim ? 1 : 0;
  if (handAim) {
    aimEl.style.transform = `translate(${aim.x * innerWidth}px, ${aim.y * innerHeight}px)`;
    aimEl.classList.toggle('hover', hoverNow >= 0);
    aimEl.classList.toggle('pinch', aim.pinch);
  }
  canvas.style.cursor = mouseAim && hoverNow >= 0 ? 'pointer' : '';

  // 魔法棒
  wand.active = introDone && (gest.cur === 'point' && time - wand.handT < 0.4 || (!dragging && time - wand.mouseT < 0.5));
  mainU.uHandF.value = damp(mainU.uHandF.value, wand.active ? 1 : 0, 6, dt);
  if (wand.active) {
    mainU.uHand.value.lerp(wand.pos, 1 - Math.exp(-dt * 18));
    const h = mainU.uHand.value;
    const moved = h.distanceTo(wand.last);
    const n = Math.min(10, 2 + Math.floor(moved * 20));
    for (let i = 0; i < n; i++) emit(h.x, h.y, h.z, (Math.random() - 0.5) * 1.2, (Math.random() - 0.3) * 1.2, (Math.random() - 0.5) * 1.2, Math.random() < 0.7 ? [1, 0.82, 0.45] : [0.7, 0.85, 1], 0.6 + Math.random() * 0.6, 0.07 + Math.random() * 0.06, -0.6, 0.96, 1);
    wand.last.copy(h);
  }

  // 节拍 / 闪光 / bloom
  mainU.uBeat.value = damp(mainU.uBeat.value, 0, 7, dt);
  groundU.uPulse.value = damp(groundU.uPulse.value, 0, 1.5, dt);
  groundU.uPulseR.value += dt * 14;
  flashA = damp(flashA, 0, 3.2, dt);
  bloomKick = damp(bloomKick, 0, 2.2, dt);
  bloom.strength = 0.62 + bloomKick * 0.7;
  flash.material.uniforms.uA.value = flashA * 0.45;
  flash.position.set(0, mode === 'galaxy' ? 1 : 5, 0);
  flash.quaternion.copy(camera.quaternion);

  // 树顶星
  const introT = mainU.uIntro.value;
  const starTree = new THREE.Vector3(0, 10.3, 0);
  if (!introDone && introStart !== null) {
    const h = Math.min(1, introT * 1.12) * 0.985;
    const y = h * H, r = helixR(y), th = (y / H) * TAU * RIB_TURNS - mainU.uRot.value;
    starTree.set(Math.cos(th) * r, y, Math.sin(th) * r);
    if (introT > 0.97) starTree.lerp(new THREE.Vector3(0, 10.3, 0), (introT - 0.97) / 0.03);
  }
  const starPos = [starTree, new THREE.Vector3(0, 1.3, 0), new THREE.Vector3(0, 9.2, 0), new THREE.Vector3(0, 9.9, 0)];
  tmpV.set(0, 0, 0); starPos.forEach((p, i) => tmpV.addScaledVector(p, wn[i]));
  star.position.copy(tmpV);
  const starScale = (wn[0] * 1.15 + wn[1] * 1.8 + wn[2] * 0.6 + wn[3] * 0.45) * (introDone ? 1 : 0.65 + 0.35 * introT);
  star.scale.setScalar(starScale);
  star.quaternion.copy(camera.quaternion);
  starU.uA.value = introStart === null ? 0 : damp(starU.uA.value, 1, 3, dt);

  // 照片
  camera.getWorldDirection(fwd);
  const n = photos.length;
  const showK = introDone ? 1 : 0;
  photos.forEach((p, i) => {
    const yT = 1.7 + ((i + 0.5) / n) * 6.6;
    const aT = i * 2.399 - mainU.uRot.value;
    const rT = RB * (1 - yT / H) * 1.05 + 0.4;
    const pTree = [Math.cos(aT) * rT, yT, Math.sin(aT) * rT];
    const gr = 6.5 + (i % 3) * 2.8, ga = (i / n) * TAU + galaxyU.uAngle.value;
    const pGal = [Math.cos(ga) * gr, 1.5 + Math.sin(time * 0.8 + i) * 0.35, Math.sin(ga) * gr];
    const ra = (i / n) * TAU + time * 0.12;
    const pRing = [Math.cos(ra) * 10.5, 5.2 + Math.sin(time * 0.9 + i * 1.7) * 1.2, Math.sin(ra) * 10.5];
    let tx = pTree[0] * wn[0] + pGal[0] * wn[1] + pRing[0] * (wn[2] + wn[3]);
    let ty = pTree[1] * wn[0] + pGal[1] * wn[1] + pRing[1] * (wn[2] + wn[3]);
    let tz = pTree[2] * wn[0] + pGal[2] * wn[1] + pRing[2] * (wn[2] + wn[3]);
    let sc = (0.6 * wn[0] + 2.0 * wn[1] + 1.25 * (wn[2] + wn[3])) * showK;
    p.hv = damp(p.hv || 0, i === hoverNow ? 1 : 0, 10, dt);  // 被魔法棒指着：放大、变亮、停止自转
    sc *= 1 + 0.35 * p.hv;
    p.mesh.material.color.setScalar(0.52 + 0.43 * p.hv);
    p.spin = (p.spin || 0) + dt * 1.8 * (1 - p.hv);
    if (p.hv > 0.01) p.spin = damp(p.spin, Math.round((p.spin + i * 0.9) / TAU) * TAU - i * 0.9, 8 * p.hv, dt);  // 转回正面
    if (i === focusIdx) {
      tmpV.copy(camera.position).addScaledVector(fwd, 7.5);
      tx = tmpV.x; ty = tmpV.y; tz = tmpV.z;
      // 照片宽度最多占屏幕宽的 54%（手机竖屏不会撑爆）
      const viewW = 2 * 7.5 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
      sc = Math.min(2.9, viewW * 0.54);
    }
    const k = 1 - Math.exp(-dt * (i === focusIdx ? 6 : 3.5));
    p.mesh.position.x += (tx - p.mesh.position.x) * k;
    p.mesh.position.y += (ty - p.mesh.position.y) * k;
    p.mesh.position.z += (tz - p.mesh.position.z) * k;
    const s = p.mesh.scale.x + (Math.max(sc, 0.001) - p.mesh.scale.x) * k;
    p.mesh.scale.setScalar(s);
    photoLayer(p, i === focusIdx || (p.front && s > 1.4));  // 飞回去缩小了再放回树上
    p.mesh.quaternion.copy(camera.quaternion);
    p.rz = i === focusIdx ? Math.sin(time * 1.2) * 0.03 : p.tilt + Math.sin(time + i) * 0.05;
    p.mesh.rotateZ(p.rz);
    if (i !== focusIdx && wn[1] > 0.01) p.mesh.rotateY(wn[1] * (p.spin + i * 0.9));  // 星河里照片自己也在转
  });
  gifts.forEach((g, i) => {
    const u = g.userData;
    const ga = u.a0 + galaxyU.uAngle.value * 1.2;
    const tx = u.home.x * wn[0] + Math.cos(ga) * u.gr * wn[1];
    const ty = u.home.y * wn[0] + (0.8 + Math.sin(time * 1.1 + i) * 0.6) * wn[1];
    const tz = u.home.z * wn[0] + Math.sin(ga) * u.gr * wn[1];
    const pop = introDone ? clamp((time - introDoneAt - i * 0.12) * 2.5, 0, 1) : 0;
    const sc = (wn[0] + wn[1] * 0.9) * pop;
    const k = 1 - Math.exp(-dt * 3.5);
    g.position.x += (tx - g.position.x) * k; g.position.y += (ty - g.position.y) * k; g.position.z += (tz - g.position.z) * k;
    g.scale.setScalar(Math.max(0.001, g.scale.x + (sc - g.scale.x) * k));
    g.rotation.set(wn[1] * time * (0.9 + i * 0.07), u.yaw + wn[1] * time * 1.3, wn[1] * time * 0.6);
  });
  // 金色星尘框：浮在眼前的那张全亮；被指着的那张也套一圈淡的
  const fp = focusIdx >= 0 ? photos[focusIdx] : hoverNow >= 0 ? photos[hoverNow] : null;
  frameU.uA.value = damp(frameU.uA.value, fp ? (focusIdx >= 0 ? 1 : 0.7) : 0, 5, dt);
  if (fp) { frame.position.copy(fp.mesh.position); frame.quaternion.copy(fp.mesh.quaternion); frame.scale.setScalar(fp.mesh.scale.x); }

  updateRockets(dt);
  updateMeteors(dt);
  updateSparks(dt);

  composer.render();
  placePhotoView();
  requestAnimationFrame(frameLoop);
}

// ============================================================ 启动
async function boot() {
  applyTexts();
  bindPanel();
  tickCountdown(); setInterval(tickCountdown, 1000);
  try { await document.fonts.load('64px GreatVibes'); } catch {}
  await DB.open();
  userPhotos = (await DB.get('photos')) || [];
  await rebuildPhotos();
  await buildTextTargets();
  $('loading').textContent = '';
  requestAnimationFrame((t) => { last = t; frameLoop(t); });
  if (IS_MOBILE) {
    $('camOff').innerHTML = IN_WECHAT ? '微信里开不了摄像头<br>点右上角 ··· 用浏览器打开' : '点「手势」<br>开摄像头';
    $('introTip').innerHTML = (IN_WECHAT ? '微信里开不了摄像头：点右上角 ··· 选「在浏览器打开」<br>' : '手机建议用 Safari / Chrome · 戴耳机效果更好<br>')
      + '手指拖动旋转 · 双指缩放 · 点一下放烟花<br>开启摄像头后可以用右手手势，画面不上传';
  }
  $('startBtn').onclick = () => {
    Sound.init();
    $('intro').classList.add('hide');
    startIntro();
    syncModeBar();
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) setTimeout(startHands, 1200);
  };
  window.__tree = {
    scene, galaxyU, mainU, bloom, setMode,
    skipIntro() { if (introStart === null) $('startBtn').click(); introStart = time - INTRO_DUR - 0.01; },
    snap() { for (let i = 0; i < 4; i++) wCur[i] = wTarget[i]; },
    fps() { return new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); }); }, launch, focusNext, processHands, hitPhoto, get photos() { return photos; }, get focusIdx() { return focusIdx; }, get uAngle() { return galaxyU.uAngle.value; }, get spin() { return spin; }, get time() { return time; }, get mode() { return mode; }, get introDone() { return introDone; } };
}
boot().catch((e) => { console.error(e); $('loading').textContent = '启动出错：' + e.message; });
