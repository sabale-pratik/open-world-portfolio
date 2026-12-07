// Open-world portfolio: loader, sticky scene camera, billboards, HUD.
(() => {
  const IW = 1376, IH = 768;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- loader ---------- */
  const tips = [
    'TIP: Scroll to drive through the city.',
    'TIP: Every billboard is a project. Look up.',
    'TIP: Neon signs light up as you level up.',
    'TIP: Reach the highway to start a mission with me.'
  ];
  const loader = $('#loader'), bar = $('#bar'), tip = $('#tip'), start = $('#start');
  document.body.classList.add('locked');
  let pct = 0, ti = 0;
  // preload the poster frames of the Flow videos (videos stream in after)
  const imgs = $$('.world video').map(v => { const i = new Image(); i.src = v.poster; return i; });
  let loaded = 0;
  imgs.forEach(i => (i.complete ? loaded++ : i.addEventListener('load', () => loaded++, { once: true })));
  const tipTimer = setInterval(() => { ti = (ti + 1) % tips.length; tip.textContent = tips[ti]; }, 1600);
  const ldTimer = setInterval(() => {
    const target = Math.max(loaded / imgs.length, 0.3) * 100;
    pct = Math.min(100, pct + Math.max(2, (target - pct) * 0.25));
    bar.style.width = pct + '%';
    if (pct >= 100 && loaded >= imgs.length) { clearInterval(ldTimer); start.classList.add('show'); setTimeout(go, 1400); }
  }, 90);
  function go() {
    if (loader.classList.contains('gone')) return;
    clearInterval(tipTimer); loader.classList.add('gone'); document.body.classList.remove('locked');
  }
  start.addEventListener('click', go);
  loader.addEventListener('click', () => { if (pct > 60) go(); });

  /* ---------- homography for billboards ---------- */
  function solve(A, b) { // gaussian elimination, 8x8
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let m = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
      [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]];
      for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
    }
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
    return x;
  }
  function quadMatrix(w, h, q) {
    const src = [[0, 0], [w, 0], [w, h], [0, h]], A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = q[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    const [a, bb, c, d, e, f, g, hh] = solve(A, b);
    return `matrix3d(${a},${d},0,${g},${bb},${e},0,${hh},0,0,1,0,${c},${f},0,1)`;
  }
  $$('.board').forEach(el => {
    const q = el.dataset.quad.split(' ').map(p => p.split(',').map(Number));
    const w = +el.dataset.w, h = +el.dataset.h;
    el.style.width = w + 'px'; el.style.height = h + 'px';
    el.style.transform = quadMatrix(w, h, q);
  });

  /* ---------- projects ---------- */
  const projects = [
    ['Shambhala Tech', 'My company website. Try the >_ Agent: an AI terminal that answers visitors live.', 'https://shambhalatech.co.in/'],
    ['AI Studio', 'Describe a business, get a website design in a minute with a live preview and an AI brief.', 'https://shambhalatech.co.in/ai-studio/'],
    ['ASCII Portrait', 'Turns a photo into animated ASCII art in the browser. Open source on GitHub.', 'https://github.com/sabale-pratik/animated-ASCII-portrait'],
    ['AI Reel Engine', 'My Python pipeline for reels: voice, word captions, edits and music, posted every day.', 'https://www.instagram.com/opensource.soul/']
  ];
  const slides = $$('#slides .slide');
  let curP = -1;
  function setProject(i) {
    if (i === curP) return; curP = i;
    slides.forEach((s, k) => s.classList.toggle('on', k === i));
    $('#pnum').textContent = `0${i + 1}/0${projects.length}`;
    $('#ptitle').textContent = projects[i][0];
    $('#pdesc').textContent = projects[i][1];
    $('#plink').href = projects[i][2];
  }
  setProject(0);

  /* ---------- floating projects screen: fit to width ---------- */
  const screen = $('.screen');
  function fitScreen() {
    if (!screen) return;
    const s = Math.min(1, (innerWidth - 28) / 640, (innerHeight * 0.36) / 330);
    screen.style.transform = `translateX(-50%) perspective(900px) rotateY(-8deg) scale(${s})`;
  }
  fitScreen(); addEventListener('resize', fitScreen);

  /* ---------- camera ---------- */
  const scenes = $$('.scene').map(sec => ({
    sec, world: $('.world', sec), caption: $('.caption', sec),
    pan: sec.dataset.pan.split(',').map(Number), fy: +(sec.dataset.fy || 0.5),
    neons: $$('.neon', sec), video: $('video', sec), title: $('.title-card', sec)
  }));
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const labels = ['SUNSET BLVD', 'MARINA', 'NEON DISTRICT', 'SKYLINE HWY'];
  const route = [[18, 78], [38, 36], [62, 34], [78, 20]];
  let shownPassed = false;
  const stars = $$('#stars i'), xp = $('#xp'), blip = $('#blip'), mapLabel = $('#maplabel'), passed = $('#passed');

  function frame() {
    const vw = innerWidth, vh = innerHeight;
    let active = 0, total = 0;
    scenes.forEach((s, idx) => {
      const r = s.sec.getBoundingClientRect();
      const span = r.height - vh;
      const p = Math.min(1, Math.max(0, -r.top / span));
      if (r.top <= vh * .5) active = idx;
      const on = !(r.bottom < 0 || r.top > vh);
      if (s.video) { if (on && s.video.paused) s.video.play().catch(() => {}); else if (!on && !s.video.paused) s.video.pause(); }
      if (!on) return;
      if (s.title) s.title.style.opacity = Math.max(0, 1 - Math.max(0, p - 0.25) * 4);
      const t = ease(p);
      const zoom = 1 + 0.08 * t;
      const s0 = Math.max(vw / IW, vh / IH) * zoom;
      const v = vw / (IW * s0);
      const c = s.pan[0] + (s.pan[1] - s.pan[0]) * t;
      const fx = v >= 1 ? .5 : Math.min(1, Math.max(0, (c - v / 2) / (1 - v)));
      const ox = (vw - IW * s0) * fx, oy = (vh - IH * s0) * s.fy;
      s.world.style.transform = `translate3d(${ox}px,${oy}px,0) scale(${s0})`;
      if (s.sec.id === 'projects') setProject(Math.min(projects.length - 1, Math.floor(p * projects.length * 0.999)));
      if (s.neons.length) s.neons.forEach((n, k) => n.classList.toggle('lit', p > k / (s.neons.length + 2)));
    });
    const doc = document.documentElement;
    total = Math.min(1, scrollY / Math.max(1, doc.scrollHeight - vh));
    xp.textContent = String(Math.round(total * 999999)).padStart(6, '0');
    stars.forEach((st, k) => st.classList.toggle('on', total > (k + .5) / 5.5));
    const seg = total * 3, i0 = Math.min(2, Math.floor(seg)), f = seg - i0;
    blip.style.left = route[i0][0] + (route[i0 + 1][0] - route[i0][0]) * f + '%';
    blip.style.top = route[i0][1] + (route[i0 + 1][1] - route[i0][1]) * f + '%';
    mapLabel.textContent = labels[active];
    if (total > 0.985 && !shownPassed) {
      shownPassed = true; passed.classList.add('show');
      setTimeout(() => passed.classList.remove('show'), 2600);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ---------- clock ---------- */
  const clock = $('#clock');
  const tick = () => { const d = new Date(); clock.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  tick(); setInterval(tick, 10000);
})();
