/* Zuhaib Abdul Wahid — portfolio
   Classic script with a dynamic import of three.js, so it also runs when index.html is opened straight from a folder. */
(async () => {
let THREE = null;
try { THREE = await import('three'); } catch (e) { /* offline: everything except the WebGL scenes still works */ }

const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const skipIntro = new URLSearchParams(location.search).has('skip');   // ?skip opens straight to the page
const gsap = window.gsap;
const ST = window.ScrollTrigger;
const hasGsap = !!(gsap && ST);
if (hasGsap) { gsap.registerPlugin(ST); root.classList.add('js-anim'); }
const isDesktop = () => innerWidth > 860;

const mouse = { x: 0, y: 0, sx: 0, sy: 0, px: innerWidth / 2, py: innerHeight / 2 };
addEventListener('pointermove', e => {
  mouse.px = e.clientX; mouse.py = e.clientY;
  mouse.x = (e.clientX / innerWidth) * 2 - 1;
  mouse.y = -((e.clientY / innerHeight) * 2 - 1);
}, { passive: true });

const hero = document.getElementById('home');
const nav = document.querySelector('.nav');

/* =====================================================================
   0. VOICE INTRODUCTION — plays only while the hero is on screen.
      Uses a recording if <section id="home" data-voice-file="..."> names one,
      otherwise the best natural English voice the visitor's browser has.
   ===================================================================== */
const Voice = (() => {
  const btn = document.querySelector('.voice');
  const label = btn.querySelector('.v-label');
  const LINES = [
    'Hi, I’m Zuhaib Abdul Wahid — a Software Developer from Karachi, Pakistan.',
    'I have over seven years of hands-on experience building and maintaining production websites across WordPress, Laravel, Shopify and PHP,',
    'along with front-end development, e-commerce, technical SEO and performance optimization.',
    'Welcome to my portfolio.'
  ];
  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  const file = hero.dataset.voiceFile;
  let audio = null, voice = null, state = 'idle', played = false, gesture = false, run = 0;

  if (file) {
    audio = new Audio(file); audio.preload = 'auto';
    audio.addEventListener('ended', () => set('done'));
    audio.addEventListener('error', () => { audio = null; if (!synth) btn.hidden = true; });
  }
  if (!file && !synth) btn.hidden = true;

  const PREFS = [/Andrew.*Natural/i, /Brian.*Natural/i, /Guy.*Natural/i, /Christopher.*Natural/i, /Eric.*Natural/i,
    /Ryan.*Natural/i, /Thomas.*Natural/i, /Natural/i, /Google UK English Male/i, /Google US English/i,
    /^Daniel/i, /^Aaron/i, /^Alex$/i, /^Fred/i, /David/i, /Mark/i];
  function pick() {
    if (!synth) return;
    const all = synth.getVoices().filter(v => /^en(-|_|$)/i.test(v.lang));
    for (const p of PREFS) { const v = all.find(v => p.test(v.name)); if (v) { voice = v; return; } }
    voice = all[0] || null;
  }
  if (synth) { pick(); if (synth.addEventListener) synth.addEventListener('voiceschanged', pick); else synth.onvoiceschanged = pick; }

  function set(s) {
    state = s;
    btn.classList.toggle('speaking', s === 'speaking');
    btn.setAttribute('aria-pressed', s === 'speaking');
    label.textContent = s === 'speaking' ? 'Stop voice intro' : (played ? 'Replay voice intro' : 'Play voice intro');
  }
  const heroInView = () => scrollY < innerHeight * .12;

  // must run inside a user gesture: lets the browser speak later
  function unlock() {
    if (gesture) return;
    gesture = true;
    try {
      if (audio) { audio.muted = true; const p = audio.play(); if (p) p.then(() => { audio.pause(); audio.currentTime = 0; audio.muted = false; }).catch(() => { audio.muted = false; }); }
      else if (synth) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); }
    } catch (e) {}
  }

  function play() {
    if (!heroInView()) return;
    const id = ++run;
    played = true;
    if (audio) {
      audio.currentTime = 0;
      const p = audio.play();
      set('speaking');
      if (p) p.catch(() => set('idle'));
      return;
    }
    if (!synth) return;
    if (!voice) pick();
    const natural = voice && /Natural|Online|Google/i.test(voice.name);
    synth.cancel();
    set('speaking');
    let i = 0;
    const next = () => {
      if (id !== run || state !== 'speaking') return;
      if (i >= LINES.length) { set('done'); return; }
      const u = new SpeechSynthesisUtterance(LINES[i++]);
      if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-US';
      u.rate = natural ? 1 : .94; u.pitch = 1; u.volume = 1;
      u.onend = next;
      u.onerror = () => { if (id === run && state === 'speaking') set('done'); };
      synth.speak(u);
    };
    setTimeout(next, 80);   // a short gap after cancel(), or some browsers drop the first line
  }

  function stop() {
    run++;
    if (audio) audio.pause();
    if (synth && (synth.speaking || synth.pending)) synth.cancel();
    if (state === 'speaking') set('done');
  }

  btn.addEventListener('click', () => {
    unlock();
    if (state === 'speaking') stop();
    else { if (!heroInView()) { scrollToY(0); setTimeout(play, 900); } else play(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  addEventListener('pagehide', stop);
  set('idle');

  return {
    unlock, play, stop,
    autoStart() { if (gesture && !played) play(); },
    get speaking() { return state === 'speaking'; }
  };
})();

/* =====================================================================
   1. INTRO — terracotta liquid shader behind a draggable zipper
   ===================================================================== */
const intro = document.getElementById('intro');
const flap = document.getElementById('flap');
const pull = document.getElementById('pull');
const teeth = ['teethL', 'teethR', 'teethC1', 'teethC2'].map(id => document.getElementById(id));
let introFinished = false;

const fluid = (() => {
  if (!THREE) return null;
  try {
    const canvas = document.getElementById('fluid');
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 1.25));
    const scene = new THREE.Scene();
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const uniforms = { uTime: { value: 0 }, uRes: { value: new THREE.Vector2() }, uMouse: { value: new THREE.Vector2() } };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv; uniform float uTime; uniform vec2 uRes; uniform vec2 uMouse;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
        float fbm(vec2 p){ float v=0., a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ v+=a*noise(p); p=m*p; a*=.5; } return v; }
        void main(){
          vec2 uv = vUv; vec2 p = (uv - .5) * vec2(uRes.x/uRes.y, 1.) * 2.;
          float t = uTime * .06;
          p += uMouse * .12;
          vec2 q = vec2(fbm(p + t), fbm(p + vec2(5.2,1.3) - t));
          vec2 r = vec2(fbm(p + 3.5*q + vec2(1.7,9.2) + t*1.4), fbm(p + 3.5*q + vec2(8.3,2.8) - t));
          float f = fbm(p + 3.0*r);
          // terracotta silk with peach light, like the studio wall
          vec3 base = vec3(.24,.09,.04), deep = vec3(.47,.18,.08), terra = vec3(.78,.36,.18), peach = vec3(1.,.82,.66);
          vec3 col = mix(deep, terra, smoothstep(.4,.95,r.y));
          col = mix(col, peach, smoothstep(.78,1.05,q.y) * .45);
          float ribbon = smoothstep(.42,.8,f) * smoothstep(1.05,.6,f);
          vec3 c = mix(base, col, clamp(ribbon * 1.1 + pow(f, 3.) * .55, 0., 1.));
          c *= smoothstep(1.8, .2, length((uv-.5)*vec2(1.1,1.))) * .4 + .6;
          gl_FragColor = vec4(c, 1.);
        }`
    });
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
    const size = () => { r.setSize(innerWidth, innerHeight, false); uniforms.uRes.value.set(innerWidth, innerHeight); };
    size(); addEventListener('resize', size);
    const clock = new THREE.Clock();
    (function loop() {
      if (introFinished) return;
      mouse.sx += (mouse.x - mouse.sx) * .06; mouse.sy += (mouse.y - mouse.sy) * .06;
      uniforms.uTime.value = clock.getElapsedTime(); uniforms.uMouse.value.set(mouse.sx, mouse.sy);
      r.render(scene, cam);
      requestAnimationFrame(loop);
    })();
    return { dispose() { r.dispose(); r.forceContextLoss(); } };
  } catch (e) { return null; }
})();

let W = innerWidth, H = innerHeight;
const START = 34;
let py = START;

function drawZip() {
  W = innerWidth; H = innerHeight;
  const cx = W / 2, open = Math.max(0, py - START), w = Math.min(cx, open * 1.35);
  flap.style.clipPath = open < 1 ? 'none'
    : `polygon(0 0, ${cx - w}px 0, ${cx}px ${py}px, ${cx + w}px 0, ${W}px 0, ${W}px ${H}px, 0 ${H}px)`;
  teeth[0].setAttribute('d', `M${cx - w - 3},0 L${cx - 3},${py}`);
  teeth[1].setAttribute('d', `M${cx + w + 3},0 L${cx + 3},${py}`);
  teeth[2].setAttribute('d', `M${cx - 2},${py} L${cx - 2},${H}`);
  teeth[3].setAttribute('d', `M${cx + 2},${py + 3} L${cx + 2},${H}`);
  pull.style.transform = `translate(${cx}px, ${py}px)`;
}

function finishIntro() {
  if (introFinished) return;
  introFinished = true;
  intro.classList.add('started');
  const from = py, to = H + 500, t0 = performance.now(), dur = reduce ? 1 : 1000;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    py = from + (to - from) * (1 - Math.pow(1 - k, 3));
    drawZip();
    if (k < 1) return requestAnimationFrame(step);
    intro.classList.add('done');
    document.body.classList.remove('locked');
    if (fluid) fluid.dispose();
    intro.remove();
    onIntroDone();
  };
  requestAnimationFrame(step);
  // never leave the page locked if animation frames are throttled
  setTimeout(() => { if (document.getElementById('intro')) { py = to; drawZip(); intro.remove(); document.body.classList.remove('locked'); onIntroDone(); } }, dur + 1500);
}

function setPy(v) {
  if (introFinished) return;
  py = Math.max(START, Math.min(v, H));
  if (py > START + 4) intro.classList.add('started');
  drawZip();
  if (py > H * .72) finishIntro();
}

// touching the zipper is the user gesture that lets the browser speak the introduction
let dragging = false, dragY = 0, dragPy = 0;
intro.addEventListener('pointerdown', e => { Voice.unlock(); dragging = true; dragY = e.clientY; dragPy = py; intro.classList.add('dragging'); intro.setPointerCapture(e.pointerId); });
intro.addEventListener('pointermove', e => { if (dragging) setPy(dragPy + (e.clientY - dragY) * 1.15); });
const endDrag = () => { dragging = false; intro.classList.remove('dragging'); };
intro.addEventListener('pointerup', endDrag);
intro.addEventListener('pointercancel', endDrag);
intro.addEventListener('wheel', e => { e.preventDefault(); setPy(py + e.deltaY * .8); }, { passive: false });
pull.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') Voice.unlock();
  if (e.key === 'ArrowDown') { e.preventDefault(); setPy(py + 60); }
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); finishIntro(); }
});
addEventListener('resize', () => { if (!introFinished) drawZip(); });
drawZip();

/* =====================================================================
   2. HERO VIDEO — two copies cross-fade at the end so the loop is seamless
   ===================================================================== */
const vids = [...document.querySelectorAll('.hv')];
const playSafe = v => { const p = v.play(); if (p) p.catch(() => {}); };
let heroVisible = true, cur = 0;
if (vids.length === 2) {
  const FADE = .9;
  vids.forEach(v => { v.muted = true; v.defaultMuted = true; });
  if (reduce) vids[0].pause(); else playSafe(vids[0]);
  (function tick() {
    const a = vids[cur], b = vids[1 - cur];
    if (!reduce && heroVisible && a.duration && a.currentTime > a.duration - FADE) {
      b.currentTime = 0; playSafe(b);
      b.classList.add('is-on'); a.classList.remove('is-on');
      setTimeout(() => a.pause(), FADE * 1000 + 150);
      cur = 1 - cur;
    }
    requestAnimationFrame(tick);
  })();
}
function setHeroVisible(v) {
  if (v === heroVisible) return;
  heroVisible = v;
  if (reduce) return;
  if (v) playSafe(vids[cur]); else vids.forEach(x => x.pause());
}

/* =====================================================================
   3. LOADING SCREEN
   ===================================================================== */
const loaderEl = document.getElementById('loader');
(function runLoader() {
  const bar = loaderEl.querySelector('.ld-bar i'), pctEl = document.getElementById('pct');
  const t0 = performance.now(), MIN = reduce ? 300 : 1700, MAX = 9000;
  const steps = { img: false, fonts: false, video: false, page: false };
  const done = k => { steps[k] = true; };
  const img = loaderEl.querySelector('.ld-char');
  if (img.complete) done('img'); else { img.addEventListener('load', () => done('img')); img.addEventListener('error', () => done('img')); }
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => done('fonts'));
  const v = vids[0];
  if (!v || v.readyState >= 3) done('video');
  else { v.addEventListener('canplay', () => done('video'), { once: true }); v.addEventListener('error', () => done('video'), { once: true }); }
  if (document.readyState === 'complete') done('page'); else addEventListener('load', () => done('page'));
  let shown = 0, finished = false;
  const finish = () => {
    if (finished) return; finished = true;
    bar.style.width = '100%'; pctEl.textContent = '100';
    loaderEl.classList.add('out');
    setTimeout(() => loaderEl.remove(), 1000);
    pull.focus({ preventScroll: true });
    if (skipIntro) finishIntro();
  };
  (function step() {
    if (finished) return;
    const el = performance.now() - t0;
    const real = Object.values(steps).filter(Boolean).length / 4;
    const target = Math.min(real, el / MIN) * 100;
    shown += (target - shown) * .12;
    if (target >= 100 && shown > 99.4) shown = 100;
    bar.style.width = shown + '%'; pctEl.textContent = Math.round(shown);
    if (shown >= 100 || el > MAX) return finish();
    requestAnimationFrame(step);
  })();
  setTimeout(finish, MAX + 500);   // safety net when animation frames are throttled
})();

/* =====================================================================
   4. SMOOTH SCROLL (Lenis) + ScrollTrigger
   ===================================================================== */
let lenis = null;
if (window.Lenis && !reduce) {
  lenis = new window.Lenis({ lerp: .09, smoothWheel: true, wheelMultiplier: 1 });
  lenis.stop();
  if (hasGsap) {
    lenis.on('scroll', ST.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  } else {
    (function raf(t) { lenis.raf(t); requestAnimationFrame(raf); })(performance.now());
  }
}
function scrollToY(y) {
  if (lenis) lenis.scrollTo(y, { duration: 1.4 });
  else scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
}
const sectionTop = el => {
  if (el === hero) return 0;
  return el.getBoundingClientRect().top + scrollY;
};

/* =====================================================================
   5. TEXT SPLITTING (words for headings, letters for the hero name)
   ===================================================================== */
function splitWords(el) {
  const walk = node => {
    [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(p => {
          if (!p) return;
          if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
          const w = document.createElement('span'); w.className = 'w';
          const wi = document.createElement('span'); wi.className = 'wi'; wi.textContent = p;
          w.appendChild(wi); frag.appendChild(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) walk(n);
    });
  };
  walk(el);
}
document.querySelectorAll('.split').forEach(splitWords);
const hn = document.querySelector('.hero-name .hn');
hn.innerHTML = [...hn.textContent].map(c => `<span class="ch">${c}</span>`).join('');

/* =====================================================================
   6. AFTER THE ZIPPER: hero entrance, then the voice introduction
   ===================================================================== */
function onIntroDone() {
  if (onIntroDone.ran) return; onIntroDone.ran = true;
  if (lenis) lenis.start();
  if (!hasGsap) { Voice.autoStart(); return; }
  if (reduce) { gsap.set('.hero-name .ch, .ha', { clearProps: 'all' }); gsap.set('.ha', { opacity: 1 }); gsap.set('.hero-name .ch', { y: 0, yPercent: 0 }); Voice.autoStart(); return; }
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.fromTo('.hero-media', { scale: 1.14 }, { scale: 1, duration: 2.4, ease: 'power3.out' }, 0)
    .fromTo(nav, { y: -80, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1 }, .25)
    .fromTo('.hero-name .ch', { y: 0, yPercent: 110, rotate: 8 }, { y: 0, yPercent: 0, rotate: 0, duration: 1.3, stagger: .055 }, .2)
    .fromTo('.ha', { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, stagger: .08 }, .45)
    .call(() => Voice.autoStart(), null, .9);
  ST.refresh();
}

/* =====================================================================
   8. HIGHLIGHTS — interactive 3D bar scene, one bar per project
   ===================================================================== */
const projs = [...document.querySelectorAll('.proj')];
const idxBtns = [...document.querySelectorAll('.work-index button')];
const progressBar = document.querySelector('.work-progress span');
let active = 0, bars = null, workST = null;

function setProject(i, fromUser) {
  i = Math.max(0, Math.min(projs.length - 1, i));
  if (i === active && !fromUser) return;
  active = i;
  projs.forEach((p, k) => p.classList.toggle('is-active', k === i));
  idxBtns.forEach((b, k) => { b.classList.toggle('is-active', k === i); b.setAttribute('aria-pressed', k === i); });
  if (progressBar) progressBar.style.transform = `scaleX(${(i + 1) / projs.length})`;
  if (bars) bars.setActive(i);
}
function goProject(i) {
  if (workST && isDesktop()) {
    const y = workST.start + (i + .5) / projs.length * (workST.end - workST.start);
    scrollToY(y);
  }
  setProject(i, true);
}
idxBtns.forEach((b, i) => b.addEventListener('click', () => goProject(i)));

bars = (() => {
  const canvas = document.getElementById('bars');
  if (!THREE || !canvas) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x120f0d, 14, 30);
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
  camera.position.set(6.2, 5.6, 11.5);
  const look = new THREE.Vector3(0, 1.4, 0);

  scene.add(new THREE.HemisphereLight(0xffe7d2, 0x1a120e, .55));
  const key = new THREE.DirectionalLight(0xffdcc0, 2.1);
  key.position.set(-6, 10, 7); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
  key.shadow.radius = 6;
  scene.add(key);
  const glow = new THREE.PointLight(0xff7a3d, 18, 7, 1.6);
  scene.add(glow);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: .92, metalness: 0 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const grid = new THREE.GridHelper(24, 24, 0x5a3a28, 0x2c221c);
  grid.material.transparent = true; grid.material.opacity = .35; grid.position.y = .002; scene.add(grid);

  const group = new THREE.Group(); scene.add(group);
  const BASE = [2.1, 2.9, 2.4, 3.3, 2.6, 3.0, 2.2];
  const GAP = 1.32, n = BASE.length;
  const geo = new THREE.BoxGeometry(.92, 1, .92); geo.translate(0, .5, 0);
  const edgeGeo = new THREE.EdgesGeometry(geo);
  const cDark = new THREE.Color(0x2c2622), cTerra = new THREE.Color(0xc8643a), cHover = new THREE.Color(0x4a3a30);
  const items = BASE.map((h, i) => {
    const mat = new THREE.MeshStandardMaterial({ color: cDark.clone(), roughness: .48, metalness: .12, emissive: new THREE.Color(0x000000) });
    const m = new THREE.Mesh(geo, mat);
    m.position.x = (i - (n - 1) / 2) * GAP; m.scale.y = .01;
    m.castShadow = true; m.receiveShadow = true; m.userData.i = i;
    const edges = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0x6b4a36, transparent: true, opacity: .45 }));
    m.add(edges);
    group.add(m);
    return { m, mat, edges, h, target: h, hover: 0 };
  });

  // drifting embers for depth
  const EN = 140, ep = new Float32Array(EN * 3), es = new Float32Array(EN);
  for (let i = 0; i < EN; i++) { ep[i * 3] = (Math.random() - .5) * 16; ep[i * 3 + 1] = Math.random() * 7; ep[i * 3 + 2] = (Math.random() - .5) * 10; es[i] = Math.random() * 100; }
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  const embers = new THREE.Points(eGeo, new THREE.PointsMaterial({ color: 0xffb58a, size: .05, transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(embers);

  let act = 0, hovered = -1, visible = false, rx = 0, ry = 0;
  const ray = new THREE.Raycaster(), pt = new THREE.Vector2();
  function setActive(i) { act = i; items.forEach((it, k) => { it.target = it.h + (k === i ? 1.1 : 0); }); }
  setActive(0);

  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(w / h < 1.2 ? 7.5 : 6.2, 5.6, w / h < 1.2 ? 14 : 11.5);
    camera.updateProjectionMatrix();
  }
  size(); addEventListener('resize', size);
  const pick = e => {
    const r = canvas.getBoundingClientRect();
    pt.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pt, camera);
    const hit = ray.intersectObjects(items.map(it => it.m), false)[0];
    return hit ? hit.object.userData.i : -1;
  };
  canvas.addEventListener('pointermove', e => { hovered = pick(e); canvas.style.cursor = hovered >= 0 ? 'pointer' : 'grab'; });
  canvas.addEventListener('pointerleave', () => { hovered = -1; });
  canvas.addEventListener('click', e => { const i = pick(e); if (i >= 0) goProject(i); });

  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(canvas);
  const clock = new THREE.Clock();
  (function frame() {
    requestAnimationFrame(frame);
    if (!visible) return;
    const t = clock.getElapsedTime();
    items.forEach((it, k) => {
      const on = k === act;
      it.m.scale.y += (it.target + (k === hovered && !on ? .35 : 0) - it.m.scale.y) * .08;
      it.mat.color.lerp(on ? cTerra : (k === hovered ? cHover : cDark), .08);
      it.mat.emissive.lerp(on ? new THREE.Color(0x5c1e08) : new THREE.Color(0x000000), .08);
      it.edges.material.opacity += ((on ? .9 : .45) - it.edges.material.opacity) * .08;
      it.m.position.y = on ? Math.sin(t * 1.6) * .04 : 0;
    });
    const a = items[act].m;
    glow.position.set(a.position.x, a.scale.y + 1.2, 1.2);
    rx += ((finePointer ? mouse.y * .06 : 0) - rx) * .05;
    ry += ((finePointer ? mouse.x * .22 : Math.sin(t * .3) * .15) - ry) * .05;
    group.rotation.y = -.28 + ry; group.rotation.x = rx;
    const pos = eGeo.attributes.position;
    for (let i = 0; i < EN; i++) { let y = pos.array[i * 3 + 1] + .004 + Math.sin(t + es[i]) * .002; if (y > 7) y = 0; pos.array[i * 3 + 1] = y; }
    pos.needsUpdate = true;
    camera.lookAt(look);
    renderer.render(scene, camera);
  })();
  return { setActive };
})();

if (hasGsap) {
  // desktop: the gallery pins and scrolling steps through the projects
  ST.matchMedia({
    '(min-width: 861px)': () => {
      workST = ST.create({
        trigger: '.work-pin', start: 'top top', end: () => '+=' + Math.round(innerHeight * 3.2), pin: true, anticipatePin: 1, refreshPriority: 1,
        onUpdate: self => setProject(Math.min(projs.length - 1, Math.floor(self.progress * projs.length)))
      });
      return () => { workST = null; };
    }
  });
}

/* =====================================================================
   7. SCROLL CHOREOGRAPHY
   ===================================================================== */
const counted = new WeakSet();
function countUp(el) {
  if (counted.has(el)) return; counted.add(el);
  const end = +el.dataset.count;
  if (!hasGsap || reduce) { el.textContent = end; return; }
  const o = { v: 0 };
  gsap.to(o, { v: end, duration: 1.6, ease: 'power3.out', onUpdate: () => { el.textContent = Math.round(o.v); } });
}

if (hasGsap) {
  // hero: the studio tilts back into the page while the next sheet slides over it; the voice stops
  ST.create({
    trigger: hero, start: 'top top', end: 'bottom top', pin: true, pinSpacing: false, refreshPriority: 2,
    onUpdate: self => { if (self.progress > .08 && Voice.speaking) Voice.stop(); },
    onLeave: () => setHeroVisible(false), onEnterBack: () => setHeroVisible(true)
  });
  if (!reduce) {
    gsap.timeline({ scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } })
      .to('.hero-stage', { scale: .86, rotationX: 9, transformPerspective: 1400, y: -30, filter: 'brightness(.55)', ease: 'none' }, 0)
      .to('.hero-copy', { y: -120, opacity: 0, ease: 'none' }, 0)
      .to('.hero-ui', { opacity: 0, ease: 'none', duration: .3 }, 0);

    // pointer depth on the hero film
    if (finePointer) {
      const mx = gsap.quickTo('.hero-media', 'x', { duration: 1.2, ease: 'power3.out' });
      const my = gsap.quickTo('.hero-media', 'y', { duration: 1.2, ease: 'power3.out' });
      hero.addEventListener('pointermove', () => { mx(-mouse.x * 16); my(mouse.y * 10); });
    }
  }

  // headings rise word by word with a slight 3D hinge
  document.querySelectorAll('.split').forEach(el => {
    const words = el.querySelectorAll('.wi');
    if (reduce) return;
    gsap.fromTo(words, { yPercent: 115, rotationX: -55 }, {
      yPercent: 0, rotationX: 0, duration: 1.2, ease: 'expo.out', stagger: .035,
      scrollTrigger: { trigger: el, start: 'top 86%', once: true }
    });
  });

  // generic reveals, batched so siblings stagger
  if (!reduce) {
    if (!isDesktop()) projs.forEach(p => p.classList.add('rv'));   // on phones the projects are a stack of cards
    gsap.set('.rv', { y: 34, opacity: 0 });
    ST.batch('.rv', { start: 'top 90%', once: true, onEnter: els => gsap.to(els, { y: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: .08, overwrite: true }) });
    gsap.set('.job', { y: 50, opacity: 0 });
    ST.batch('.job', { start: 'top 88%', once: true, onEnter: els => gsap.to(els, { y: 0, opacity: 1, duration: 1.2, ease: 'expo.out', stagger: .12, overwrite: true }) });

    // capability tiles flip up out of the page in depth
    gsap.set('.cap', { opacity: 0 });
    ST.batch('.cap', {
      start: 'top 92%', once: true,
      onEnter: els => gsap.fromTo(els,
        { opacity: 0, y: 80, z: -160, rotationX: -68, transformPerspective: 900, transformOrigin: '50% 100%' },
        { opacity: 1, y: 0, z: 0, rotationX: 0, duration: 1.3, ease: 'expo.out', stagger: .07, clearProps: 'transform,opacity' })
    });

    // portrait: wipe in, then drift
    const pt = document.querySelector('.portrait .t-in'), pimg = document.querySelector('.portrait img');
    gsap.fromTo(pt, { clipPath: 'inset(100% 0% 0% 0% round 18px)' }, { clipPath: 'inset(0% 0% 0% 0% round 18px)', duration: 1.5, ease: 'expo.inOut', scrollTrigger: { trigger: pt, start: 'top 82%', once: true } });
    gsap.fromTo(pimg, { scale: 1.3 }, { scale: 1.08, duration: 1.8, ease: 'expo.out', scrollTrigger: { trigger: pt, start: 'top 82%', once: true } });
    gsap.fromTo(pimg, { yPercent: -4 }, { yPercent: 4, ease: 'none', scrollTrigger: { trigger: pt, start: 'top bottom', end: 'bottom top', scrub: true } });

    // more-items and the contact character rise with depth
    gsap.fromTo('.contact-char', { y: 160, rotationY: -18, transformPerspective: 1000 }, { y: 0, rotationY: 0, ease: 'none', scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'top 25%', scrub: true } });
  }

  ST.batch('[data-count]', { start: 'top 92%', once: true, onEnter: els => els.forEach(countUp) });

  // nav colour follows the section beneath it, and the matching link lights up
  const navLinks = [...document.querySelectorAll('.links a')];
  document.querySelectorAll('[data-theme]:not(.nav)').forEach(sec => {
    ST.create({ trigger: sec, start: 'top 40px', end: 'bottom 40px', onToggle: self => { if (self.isActive) nav.dataset.theme = sec.dataset.theme; } });
  });
  navLinks.forEach(a => {
    const sec = document.querySelector(a.getAttribute('href'));
    if (!sec) return;
    ST.create({ trigger: sec, start: 'top 45%', end: 'bottom 45%', onToggle: self => a.classList.toggle('active', self.isActive) });
  });
} else {
  document.querySelectorAll('[data-count]').forEach(countUp);
}

const setScrolled = () => nav.classList.toggle('scrolled', scrollY > 40);
addEventListener('scroll', setScrolled, { passive: true }); setScrolled();
// without GSAP, still stop the voice when leaving the hero
if (!hasGsap) addEventListener('scroll', () => { if (Voice.speaking && scrollY > innerHeight * .1) Voice.stop(); }, { passive: true });

/* =====================================================================
   9. INTERACTION — 3D tilt, magnetic buttons, cursor, nav
   ===================================================================== */
if (hasGsap && finePointer && !reduce) {
  document.querySelectorAll('.tilt').forEach(el => {
    const inner = el.querySelector('.t-in') || el;
    const big = el.classList.contains('contact-char') ? 14 : el.classList.contains('portrait') ? 9 : 12;
    gsap.set(inner, { transformPerspective: 900 });
    const rxTo = gsap.quickTo(inner, 'rotationX', { duration: .6, ease: 'power3.out' });
    const ryTo = gsap.quickTo(inner, 'rotationY', { duration: .6, ease: 'power3.out' });
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py2 = (e.clientY - r.top) / r.height;
      rxTo((.5 - py2) * big); ryTo((px - .5) * big);
      inner.style.setProperty('--gx', px * 100 + '%'); inner.style.setProperty('--gy', py2 * 100 + '%');
    });
    el.addEventListener('pointerleave', () => { rxTo(0); ryTo(0); });
  });

  document.querySelectorAll('.magnetic').forEach(el => {
    const xTo = gsap.quickTo(el, 'x', { duration: .5, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: .5, ease: 'power3.out' });
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); xTo((e.clientX - r.left - r.width / 2) * .25); yTo((e.clientY - r.top - r.height / 2) * .3); });
    el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
  });

  root.classList.add('has-cursor');
  const cursor = document.querySelector('.cursor');
  const dot = cursor.querySelector('.c-dot'), ring = cursor.querySelector('.c-ring');
  const dx = gsap.quickTo(dot, 'x', { duration: .12 }), dy = gsap.quickTo(dot, 'y', { duration: .12 });
  const rxq = gsap.quickTo(ring, 'x', { duration: .45, ease: 'power3.out' }), ryq = gsap.quickTo(ring, 'y', { duration: .45, ease: 'power3.out' });
  addEventListener('pointermove', e => { cursor.classList.add('on'); dx(e.clientX); dy(e.clientY); rxq(e.clientX); ryq(e.clientY); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => cursor.classList.remove('on'));
  document.addEventListener('pointerover', e => cursor.classList.toggle('big', !!e.target.closest('a, button, .cap, #bars, .chips li')));
}

// anchor links glide with Lenis
document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href');
  const target = id === '#home' ? hero : document.querySelector(id);
  if (!target) return;
  e.preventDefault();
  nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false');
  scrollToY(sectionTop(target));
}));

const menuBtn = document.querySelector('.menu-btn');
menuBtn.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', open); menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
});
document.addEventListener('click', e => { if (nav.classList.contains('open') && !e.target.closest('.nav')) { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); } });

document.getElementById('yr').textContent = new Date().getFullYear();

if (hasGsap) {
  ST.sort(); ST.refresh();
  addEventListener('load', () => ST.refresh());
  if (document.fonts) document.fonts.ready.then(() => ST.refresh());
}
})();
