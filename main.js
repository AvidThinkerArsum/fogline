(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.getElementById('year').textContent = new Date().getFullYear();

  /* ---------- Nav state ---------- */
  const nav = document.getElementById('nav');
  const onNav = () => nav.classList.toggle('scrolled', scrollY > 40);
  addEventListener('scroll', onNav, { passive: true }); onNav();

  /* ---------- Reveal on scroll ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
  /* ---------- Hero headline condenses out of the fog, letter by letter ---------- */
  const title = document.querySelector('.hero-title');
  // Splits a headline into letters that drift in from the fog. Reused when the demo builder rewrites it.
  function mistify(el, base = 0) {
    if (!el || reduced) return;
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    el.classList.remove('reveal');
    let line = 0;
    const split = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((word) => {
            if (!word) return;
            if (/^\s+$/.test(word)) { frag.append(' '); return; }
            const w = document.createElement('span'); w.className = 'mist-word'; w.setAttribute('aria-hidden', 'true');
            [...word].forEach((ch) => {
              const c = document.createElement('span'); c.className = 'mist'; c.textContent = ch;
              c.style.setProperty('--d', (base + line * .22 + Math.random() * .9).toFixed(2) + 's');
              c.style.setProperty('--x', ((Math.random() - .5) * 60).toFixed(1) + 'px');
              c.style.setProperty('--y', ((Math.random() - .3) * 40).toFixed(1) + 'px');
              w.append(c);
            });
            frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) {
          split(n);
          if (n.parentNode === el) line++;
        }
      });
    };
    split(el);
  }
  const titleOriginal = title ? title.innerHTML : '';
  mistify(title);
  // the rest of the hero arrives once the headline has mostly formed
  setTimeout(() => document.querySelector('.hero .eyebrow')?.classList.add('in'), 60);
  setTimeout(() => document.querySelectorAll('.hero .reveal').forEach((el) => el.classList.add('in')), reduced ? 60 : 1700);

  // Sun and fog-glow color in the 3D scene; the demo builder retints it per industry.
  const tintNow = [1, .58, .32], tintTarget = [1, .58, .32];

  /* ---------- Hero: a 3D flight up through Cascades fog (raymarched WebGL) ---------- */
  const hero = document.getElementById('top');
  const canvas = document.getElementById('fog');
  const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
  const heroProgress = () => {
    const total = hero.offsetHeight - innerHeight;
    return total > 0 ? Math.min(1, Math.max(0, scrollY / total)) : 0;
  };
  const setP = () => hero.style.setProperty('--p', heroProgress().toFixed(4));
  addEventListener('scroll', setP, { passive: true }); setP();

  if (gl) {
    const vs = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
    const fs = `
      precision highp float;
      uniform vec2 r; uniform float t; uniform float s; uniform vec2 m; uniform vec3 tint;
      const mat2 R = mat2(.8, -.6, .6, .8);
      float h2(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
        return mix(mix(h2(i), h2(i+vec2(1.,0.)), u.x), mix(h2(i+vec2(0.,1.)), h2(i+vec2(1.,1.)), u.x), u.y); }
      float ridged(vec2 p, const int OCT){ float v=0., a=.55, w=1.;
        for(int i=0;i<8;i++){ if(i>=OCT) break; float n=1.-abs(n2(p)*2.-1.); n*=n; v+=a*n*w; w=clamp(n*1.6,0.,1.); p=R*p*2.03; a*=.5; }
        return v; }
      // the Cascades: sharp ridged peaks, with a valley carved along our flight path
      float H(vec2 xz, const int OCT){
        float h = ridged(xz*.32, OCT)*1.75 - .15;
        float valley = smoothstep(.5, 4.2, abs(xz.x + sin(xz.y*.21)*.9));
        return h*(.22 + .78*valley);
      }
      float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*n2(p); p=R*p*2.1; a*=.5; } return v; }

      vec3 skyCol(vec3 rd, vec3 sun, float lift){
        float y = max(rd.y, 0.);
        vec3 low  = mix(vec3(.24,.28,.27), vec3(.86,.80,.72), lift);
        vec3 high = mix(vec3(.035,.055,.05), vec3(.42,.52,.58), lift);
        vec3 c = mix(low, high, pow(y, .55));
        float sd = max(dot(rd, sun), 0.);
        c += tint * (pow(sd, 8.)*.35 + pow(sd, 120.)*.9) * (.55 + lift*.6);
        // a lone volcano on the horizon, like Rainier on a clear day
        float ax = atan(rd.x, rd.z);
        float cone = max(0., 1. - abs(ax - .38)*8.); float pk = .01 + .075*pow(cone, 1.35) + .004*(n2(vec2(ax*90., 1.))-.5)*cone;
        if (rd.y < pk && rd.y > -.02) {
          float snow = smoothstep(pk-.035, pk-.012, rd.y);
          vec3 vc = mix(vec3(.28,.32,.33), vec3(.93,.92,.90), snow);
          c = mix(c, vc, (.28 + lift*.32) * smoothstep(0., .25, cone));
        }
        return c;
      }

      void main(){
        vec2 uv = (gl_FragCoord.xy - .5*r) / r.y;
        float lift = smoothstep(0., 1., s);
        // camera: flying slowly forward forever (time), climbing up through the fog (scroll)
        float z = t*.09 + s*3.2;
        vec3 ro = vec3(sin(z*.21)*-.9*.6, 0., z);
        ro.y = mix(.62, 3.1, lift);
        ro.y = max(ro.y, H(ro.xz, 4) + .28);
        float yaw = m.x*.35 + sin(t*.05)*.04;
        float pitch = mix(.03, -.30, lift) - m.y*.12;
        vec3 fw = normalize(vec3(sin(yaw), pitch, cos(yaw)));
        vec3 rt = normalize(cross(vec3(0.,1.,0.), fw)), up = cross(fw, rt);
        vec3 rd = normalize(fw*1.55 + rt*uv.x + up*uv.y);
        vec3 sun = normalize(vec3(.55, mix(.05, .16, lift), 1.));

        // march the terrain
        float d = .02, hit = 0.;
        for (int i = 0; i < 120; i++) {
          vec3 p = ro + rd*d;
          float h = p.y - H(p.xz, 5);
          if (h < .0015*d) { hit = 1.; break; }
          d += h*.42;
          if (d > 26.) break;
        }

        vec3 col;
        if (hit > .5) {
          vec3 p = ro + rd*d;
          vec2 e = vec2(.004*d, 0.);
          vec3 n = normalize(vec3(H(p.xz-e.xy,7)-H(p.xz+e.xy,7), 2.*e.x, H(p.xz-e.yx,7)-H(p.xz+e.yx,7)));
          float dif = clamp(dot(n, sun), 0., 1.);
          // evergreen forest below the treeline, rock above, snow on the high faces
          float tree = smoothstep(1.05, .75, p.y) * smoothstep(.55, .8, n.y);
          vec3 rock = vec3(.20,.21,.20);
          vec3 forest = vec3(.05,.10,.075) * (.7 + .6*n2(p.xz*40.));
          vec3 albedo = mix(rock, forest, tree);
          float snow = smoothstep(1.15, 1.45, p.y + n2(p.xz*6.)*.25) * smoothstep(.45, .8, n.y);
          albedo = mix(albedo, vec3(.90,.92,.93), snow);
          vec3 amb = mix(vec3(.06,.08,.075), vec3(.30,.36,.40), lift) * (.6 + .4*n.y);
          col = albedo * (amb + vec3(1.,.78,.6)*dif*(.9 + lift*.5));
        } else {
          col = skyCol(rd, sun, lift);
          d = 26.;
        }

        // height fog: a dense marine layer in the valleys, burning off upward
        float b = 1.9, a = mix(.62, .95, lift);
        float ry = abs(rd.y) < .001 ? .001 : rd.y;
        float fogAmt = a/b * exp(-ro.y*b) * (1. - exp(-d*ry*b)) / ry;
        vec3 fp = ro + rd*min(d, 12.);
        float wisp = fbm(fp.xz*.45 + vec2(t*.035, t*.01)) ;
        fogAmt *= .55 + wisp*.9;
        fogAmt = 1. - exp(-max(fogAmt, 0.));
        vec3 fogCol = mix(vec3(.40,.45,.43), vec3(.94,.93,.90), lift);
        fogCol += tint * pow(max(dot(rd, sun), 0.), 6.) * (.25 + lift*.25);
        col = mix(col, fogCol, fogAmt);

        // grade: lift shadows a touch, vignette, grain
        col = pow(col, vec3(.95));
        vec2 q = gl_FragCoord.xy / r;
        col *= .78 + .22*pow(16.*q.x*q.y*(1.-q.x)*(1.-q.y), .18);
        col += (h2(gl_FragCoord.xy + fract(t)*91.) - .5) * .028;
        gl_FragColor = vec4(col, 1.);
      }`;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(o)); return null; } return o; };
    const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    if (v && f) {
      const prog = gl.createProgram(); gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog); gl.useProgram(prog);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const U = { r: gl.getUniformLocation(prog, 'r'), t: gl.getUniformLocation(prog, 't'), s: gl.getUniformLocation(prog, 's'), m: gl.getUniformLocation(prog, 'm'), tint: gl.getUniformLocation(prog, 'tint') };

      // Render below screen resolution and let CSS scale up: fog is soft, and this keeps phones cool.
      let scale = innerWidth < 760 ? .5 : .7;
      let w = 0, hgt = 0, visible = true, lift = 0, mouse = [0, 0], mt = [0, 0];
      const size = () => {
        w = Math.max(2, Math.floor(canvas.clientWidth * scale)); hgt = Math.max(2, Math.floor(canvas.clientHeight * scale));
        canvas.width = w; canvas.height = hgt; gl.viewport(0, 0, w, hgt);
      };
      size(); addEventListener('resize', size);
      new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }).observe(canvas);
      addEventListener('pointermove', (e) => { mt = [e.clientX / innerWidth - .5, e.clientY / innerHeight - .5]; }, { passive: true });
      addEventListener('deviceorientation', (e) => { if (e.gamma != null) mt = [Math.max(-.5, Math.min(.5, e.gamma / 60)), Math.max(-.5, Math.min(.5, (e.beta - 45) / 90))]; }, { passive: true });

      const t0 = performance.now(); let raf = 0, last = t0, slow = 0;
      function frame(now) {
        raf = 0;
        // adaptive quality: if frames are slow, drop resolution a step
        const dt = now - last; last = now;
        if (dt > 34 && dt < 200) { if (++slow > 20 && scale > .32) { scale -= .1; slow = 0; size(); } } else slow = Math.max(0, slow - 1);
        lift += (heroProgress() - lift) * .07;
        mouse[0] += (mt[0] - mouse[0]) * .04; mouse[1] += (mt[1] - mouse[1]) * .04;
        gl.uniform2f(U.r, w, hgt);
        gl.uniform1f(U.t, reduced ? 20 : (now - t0) / 1000);
        gl.uniform1f(U.s, lift);
        gl.uniform2f(U.m, mouse[0], mouse[1]);
        for (let k = 0; k < 3; k++) tintNow[k] += (tintTarget[k] - tintNow[k]) * .04;
        gl.uniform3f(U.tint, tintNow[0], tintNow[1], tintNow[2]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (visible && !reduced) loop();
      }
      function loop() { if (!raf) raf = requestAnimationFrame(frame); }
      loop();
      if (reduced) addEventListener('scroll', loop, { passive: true });
    }
  }

  /* ---------- Live demo builder: the hero rewrites itself for the visitor's business ---------- */
  const INDUSTRIES = {
    restaurant: { accent: '#d9804f', soft: '#eba27a', m: ['#2a1610', '#6b3420'], punch: 'Tables, filled.', head: 'Dinner worth crossing town for.', sub: 'A page that makes {name} the obvious plan for tonight — the menu, the room, and booking in one tap.', cta: 'Book a table', tiles: ['Tonight’s menu', 'Private dining', 'Find us'], motif: '<path d="M22 14v22a6 6 0 0 0 12 0V14M28 14v52M52 14c-6 4-8 14-8 22h8v30"/>' },
    bakery: { accent: '#e0a458', soft: '#efc189', m: ['#2b1d10', '#7a5426'], punch: 'Smell it from the street.', head: 'Baked before sunrise. Gone by noon.', sub: 'A page that makes people hungry for {name} before they’ve parked — today’s bakes, hours, and pre-orders.', cta: 'Order for pickup', tiles: ['Today’s bakes', 'Custom cakes', 'Hours'], motif: '<path d="M14 52c6-18 20-28 26-28s20 10 26 28c-8 4-18 6-26 6s-18-2-26-6z"/><path d="M28 34l4 20M40 30v26M52 34l-4 20"/>' },
    winery: { accent: '#b5607a', soft: '#d38ea2', m: ['#1e0f16', '#5a2338'], punch: 'Pour them in.', head: 'Taste the valley.', sub: 'A page that puts the first glass in their hand — tastings, the wine list, and a reservation at {name}.', cta: 'Reserve a tasting', tiles: ['Tasting room', 'Wine club', 'Events'], motif: '<path d="M26 12h28c0 18-4 28-14 28S26 30 26 12zM40 40v24M30 66h20"/>' },
    dental: { accent: '#5fb3a8', soft: '#8fd0c6', m: ['#0d2124', '#25555a'], punch: 'Calm, booked, trusted.', head: 'The dentist people actually look forward to.', sub: 'A calm, reassuring page for {name} that answers every worry and books the visit — no phone tag.', cta: 'Book a visit', tiles: ['New patients', 'Insurance', 'Our team'], motif: '<path d="M24 16c-8 0-12 8-10 18 2 8 4 12 6 24 1 6 7 6 8 0l3-14c1-4 7-4 8 0l3 14c1 6 7 6 8 0 2-12 4-16 6-24 2-10-2-18-10-18-6 0-9 4-12 4s-6-4-12-4z"/>' },
    fitness: { accent: '#e86a4c', soft: '#f39a80', m: ['#200f0b', '#5e2416'], punch: 'First class on us.', head: 'Stronger starts here.', sub: 'A page with real energy for {name} — classes, coaches, and a free first session one tap away.', cta: 'Claim a free class', tiles: ['Class schedule', 'Coaches', 'Memberships'], motif: '<path d="M8 44h14l6-14 10 28 8-20 6 6h20"/>' },
    home: { accent: '#d08a42', soft: '#e7ad73', m: ['#1d1710', '#55422a'], punch: 'Booked before the bid.', head: 'Work you’ll want to show the neighbors.', sub: 'A page that shows the craft behind {name} — finished projects, honest pricing, and a quote request in seconds.', cta: 'Get a quote', tiles: ['Recent projects', 'Services', 'Reviews'], motif: '<path d="M12 40L40 16l28 24M20 34v30h40V34M34 64V48h12v16"/>' },
    realestate: { accent: '#c2ab7f', soft: '#dccaa6', m: ['#16171a', '#45474d'], punch: 'Listings that sell the view.', head: 'Find the one with the view.', sub: 'A page for {name} that lets every listing breathe — big photos, the neighborhood, and a tour booked tonight.', cta: 'Tour a home', tiles: ['Featured homes', 'Neighborhoods', 'Sell with us'], motif: '<path d="M10 64h60M18 64V30l22-14 22 14v34M32 64V44h16v20M24 36h6M50 36h6"/>' },
    law: { accent: '#8eaad0', soft: '#b5c8e3', m: ['#0e1420', '#283754'], punch: 'Trust at first glance.', head: 'Clear counsel when it counts.', sub: 'A page that makes {name} feel steady and approachable — practice areas, results, and a free first call.', cta: 'Free consultation', tiles: ['Practice areas', 'Results', 'Our attorneys'], motif: '<path d="M12 28L40 14l28 14M16 28h48M20 32v24M32 32v24M48 32v24M60 32v24M12 62h56"/>' },
    other: { accent: '#d0703f', soft: '#e3956a', m: ['#141d1a', '#33433c'], punch: 'Impossible to ignore.', head: 'The obvious choice in town.', sub: 'A page that makes {name} look exactly as good as the work really is — and turns visitors into calls.', cta: 'Get in touch', tiles: ['What we do', 'Our work', 'Contact'], motif: '<path d="M40 10v16M40 54v16M10 40h16M54 40h16M20 20l10 10M50 50l10 10M60 20L50 30M30 50L20 60"/>' },
  };
  const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const bForm = document.getElementById('bForm');
  if (bForm && title) {
    const bName = document.getElementById('bName'), bInd = document.getElementById('bIndustry');
    const bPreview = document.getElementById('bPreview'), bReset = document.getElementById('bReset'), bLabel = document.getElementById('bLabel');
    const sub = document.querySelector('.hero-sub'), eyebrow = document.querySelector('.hero .eyebrow');
    const cta = document.querySelector('.hero-cta .btn');
    const orig = { sub: sub.textContent, eyebrow: eyebrow.textContent, cta: cta.innerHTML, label: bLabel.textContent };
    const root = document.documentElement.style;
    const line = (text, cls) => { const s = document.createElement('span'); if (cls) s.className = cls; s.textContent = text; return s; };

    bForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = bName.value.trim().replace(/\s+/g, ' ').slice(0, 28);
      if (!name) { bName.focus(); return; }
      const d = INDUSTRIES[bInd.value] || INDUSTRIES.other;

      // headline: "{Name}, / out of the fog. / {industry punchline}"
      const l2 = line('out of '); const em = document.createElement('em'); em.textContent = 'the fog.'; l2.append(em);
      title.replaceChildren(line(name + ','), l2, line(d.punch, 'lift'));
      mistify(title);
      sub.textContent = d.sub.replace('{name}', name);
      eyebrow.textContent = `A first sketch for ${name} · drafted live, in your browser`;
      cta.innerHTML = 'Make this real <span aria-hidden="true">→</span>';

      // the whole page, and the light in the 3D scene, take on the industry's color
      root.setProperty('--cedar', d.accent); root.setProperty('--cedar-soft', d.soft);
      const rgb = hexRgb(d.accent); for (let k = 0; k < 3; k++) tintTarget[k] = rgb[k] * 1.1;
      if (reduced) for (let k = 0; k < 3; k++) tintNow[k] = tintTarget[k];

      // mini landing page
      const mini = document.getElementById('mini');
      mini.style.setProperty('--m1', d.m[0]); mini.style.setProperty('--m2', d.m[1]); mini.style.setProperty('--accent', d.accent);
      document.getElementById('miniUrl').textContent = name.toLowerCase().replace(/[^a-z0-9]+/g, '') + '.com';
      document.getElementById('miniBrand').textContent = name;
      document.getElementById('miniHead').textContent = d.head;
      document.getElementById('miniSub').textContent = d.sub.replace('{name}', name);
      document.getElementById('miniCta').textContent = d.cta;
      document.getElementById('miniMotif').innerHTML = d.motif;
      document.getElementById('miniTiles').replaceChildren(...d.tiles.map((t) => line(t)));
      bPreview.hidden = false; bReset.hidden = false; hero.classList.add('built');
      bLabel.textContent = 'Try another name or industry';
      document.getElementById('bOpen').lastChild.textContent = ' See your sketch';

      // carry it into the contact form
      const f = document.getElementById('form');
      if (f && f.business && !f.business.value) f.business.value = name;
    });

    // on phones the builder lives in a bottom sheet
    const builderEl = document.getElementById('builder'), bOpen = document.getElementById('bOpen');
    const sheet = (open) => { if (open) document.body.append(builderEl); else bOpen.after(builderEl); builderEl.classList.toggle('open', open); bOpen.setAttribute('aria-expanded', String(open)); if (open) setTimeout(() => bName.focus(), 300); };
    bOpen.addEventListener('click', () => sheet(true));
    document.getElementById('bClose').addEventListener('click', () => sheet(false));

    bReset.addEventListener('click', () => {
      title.innerHTML = titleOriginal; mistify(title);
      sub.textContent = orig.sub; eyebrow.textContent = orig.eyebrow; cta.innerHTML = orig.cta; bLabel.textContent = orig.label;
      root.removeProperty('--cedar'); root.removeProperty('--cedar-soft');
      tintTarget.splice(0, 3, 1, .58, .32); if (reduced) tintNow.splice(0, 3, 1, .58, .32);
      document.getElementById('bOpen').lastChild.textContent = ' See your business above the fog';
      bPreview.hidden = true; bReset.hidden = true; bName.value = ''; hero.classList.remove('built');
    });
  }

  /* ---------- Work filter tabs ---------- */
  const tabs = document.querySelectorAll('.tabs [role=tab]');
  const cards = document.querySelectorAll('.card');
  tabs.forEach((tab) => tab.addEventListener('click', () => {
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    const f = tab.dataset.filter;
    cards.forEach((c) => {
      const show = f === 'all' || c.dataset.cat === f || c.dataset.cat === 'yours';
      c.classList.toggle('hide', !show);
    });
  }));

  /* ---------- Demo cards: 3D tilt ---------- */
  if (!reduced && matchMedia('(hover: hover)').matches) {
    cards.forEach((c) => {
      c.addEventListener('pointermove', (e) => {
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        c.classList.add('tilting');
        c.style.transform = `rotateX(${(.5 - y) * 9}deg) rotateY(${(x - .5) * 11}deg) translateY(-4px)`;
        c.style.setProperty('--mx', (x * 100) + '%'); c.style.setProperty('--my', (y * 100) + '%');
      });
      c.addEventListener('pointerleave', () => { c.classList.remove('tilting'); c.style.transform = ''; });
    });
  }

  /* ---------- Live preview modal ---------- */
  const modal = document.getElementById('modal');
  const frameEl = document.getElementById('modalFrame');
  document.querySelectorAll('.card-hit[data-url]').forEach((b) => b.addEventListener('click', () => {
    const url = b.dataset.url;
    if (innerWidth < 760 || !modal.showModal) { open(url, '_blank', 'noopener'); return; }
    document.getElementById('modalTitle').textContent = b.dataset.name + ' — live';
    document.getElementById('modalOpen').href = url;
    frameEl.src = url;
    modal.showModal();
  }));
  const closeModal = () => { modal.close(); };
  document.getElementById('modalClose').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  modal.addEventListener('close', () => { frameEl.src = 'about:blank'; });

  /* ---------- Process: stacked cards recede as the next one arrives ---------- */
  const steps = [...document.querySelectorAll('.step')];
  const onStack = () => {
    if (reduced) return;
    steps.forEach((card, i) => {
      const next = steps[i + 1];
      if (!next) { card.style.transform = ''; card.style.filter = ''; return; }
      const top = card.getBoundingClientRect().top;
      const nTop = next.getBoundingClientRect().top;
      // 0 when the next card is a full screen away, 1 when it has landed on top
      const p = Math.min(1, Math.max(0, 1 - (nTop - top) / innerHeight));
      card.style.transform = `scale(${1 - p * 0.06}) translateY(${-p * 18}px)`;
      card.style.filter = `brightness(${1 - p * 0.45}) saturate(${1 - p * 0.3})`;
    });
  };
  let stackRaf = 0;
  addEventListener('scroll', () => { if (!stackRaf) stackRaf = requestAnimationFrame(() => { stackRaf = 0; onStack(); }); }, { passive: true });
  addEventListener('resize', onStack); onStack();

  /* ---------- Contact form ---------- */
  const form = document.getElementById('form');
  const status = document.getElementById('formStatus');
  const presets = { free: 'Free first screen', landing: 'Landing — $3,370', flagship: 'Flagship — $8,140', budget: 'Different budget' };
  document.querySelectorAll('[data-preset]').forEach((a) => a.addEventListener('click', () => {
    const val = presets[a.dataset.preset];
    const input = form.querySelector(`input[name=interest][value="${val}"]`);
    if (input) input.checked = true;
    if (a.dataset.preset === 'free') setTimeout(() => form.website.focus({ preventScroll: true }), 700);
  }));

  // Submissions are delivered to the studio inbox by FormSubmit (formsubmit.co).
  const ENDPOINT = 'https://formsubmit.co/ajax/egabanez@hotmail.com';

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    let ok = true;
    ['name', 'business', 'email'].forEach((n) => {
      const el = form[n]; const bad = !el.value.trim() || (n === 'email' && !/^\S+@\S+\.\S+$/.test(el.value));
      el.classList.toggle('invalid', bad); if (bad) ok = false;
    });
    if (!ok) { status.className = 'form-status err'; status.textContent = 'Just need your name, business and a working email.'; return; }
    if (form._honey.value) return;

    const btn = form.querySelector('.btn-submit');
    btn.disabled = true; btn.querySelector('.label').textContent = 'Sending…';
    status.className = 'form-status'; status.textContent = '';
    const data = Object.fromEntries(new FormData(form));
    delete data._honey;
    data._subject = `New Fogline lead: ${data.business} (${data.interest})`;
    data._template = 'table';
    try {
      const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === 'false' || json.success === false) throw new Error(json.message || 'send failed');
      form.classList.add('sent');
      form.innerHTML = `<h3>Got it, ${escapeHtml(data.name.split(' ')[0])}.</h3><p>We'll be in touch within one business day. Keep an eye on ${escapeHtml(data.email)}.</p>`;
    } catch (err) {
      btn.disabled = false; btn.querySelector('.label').textContent = 'Send it to Fogline';
      status.className = 'form-status err';
      status.innerHTML = 'That didn’t go through. Please try again, or call or text <a href="tel:+12066054813">(206) 605-4813</a>.';
    }
  });
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
})();
