(() => {
  const osReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paused = document.documentElement.dataset.motion === 'off';
  const reduced = osReduced || paused;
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
  if (title && !reduced) {
    title.setAttribute('aria-label', title.textContent.replace(/\s+/g, ' ').trim());
    title.classList.remove('reveal');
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
              // each letter starts somewhere in the fog and drifts into place
              c.style.setProperty('--d', (line * .22 + Math.random() * .9).toFixed(2) + 's');
              c.style.setProperty('--x', ((Math.random() - .5) * 60).toFixed(1) + 'px');
              c.style.setProperty('--y', ((Math.random() - .3) * 40).toFixed(1) + 'px');
              w.append(c);
            });
            frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) {
          split(n);
          if (n.parentNode === title) line++;
        }
      });
    };
    split(title);
  }
  // the rest of the hero arrives once the headline has mostly formed
  setTimeout(() => document.querySelector('.hero .eyebrow')?.classList.add('in'), 60);
  setTimeout(() => document.querySelectorAll('.hero .reveal').forEach((el) => el.classList.add('in')), reduced ? 60 : 1700);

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
      uniform vec2 r; uniform float t; uniform float s; uniform vec2 m;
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
        c += vec3(1., .58, .32) * (pow(sd, 8.)*.35 + pow(sd, 120.)*.9) * (.55 + lift*.6);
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
        fogCol += vec3(1.,.6,.35) * pow(max(dot(rd, sun), 0.), 6.) * (.25 + lift*.25);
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
      const U = { r: gl.getUniformLocation(prog, 'r'), t: gl.getUniformLocation(prog, 't'), s: gl.getUniformLocation(prog, 's'), m: gl.getUniformLocation(prog, 'm') };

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
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (visible && !reduced) loop();
      }
      function loop() { if (!raf) raf = requestAnimationFrame(frame); }
      loop();
      if (reduced) addEventListener('scroll', loop, { passive: true });
    }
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

  /* ---------- The 50 ms test: flash two first screens, then ask ---------- */
  const blink = document.getElementById('blink');
  if (blink) {
    const screen = document.getElementById('blinkScreen');
    const idle = document.getElementById('blinkIdle');
    const led = document.getElementById('blinkLed');
    const run = document.getElementById('blinkRun');
    const pick = document.getElementById('blinkPick');
    const result = document.getElementById('blinkResult');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    let order = [0, 1]; // 0 = template, 1 = crafted
    let busy = false;

    const flash = async (which) => {
      await frame();
      screen.classList.add('show-' + which); led.classList.add('on');
      await wait(50);
      screen.classList.remove('show-' + which); led.classList.remove('on');
    };

    run.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      blink.classList.remove('revealed');
      pick.hidden = true; result.textContent = '';
      run.textContent = 'Watch the screen…'; run.disabled = true;
      order = Math.random() < .5 ? [0, 1] : [1, 0];
      for (const n of ['3', '2', '1']) { idle.textContent = n; await wait(520); }
      idle.textContent = '';
      await flash(order[0]);
      await wait(700);
      await flash(order[1]);
      await wait(250);
      idle.textContent = '?';
      pick.hidden = false;
      pick.querySelector('button').focus({ preventScroll: true });
      run.textContent = 'Run it again'; run.disabled = false;
      busy = false;
    });

    pick.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick]');
      if (!b || busy) return;
      const chose = order[+b.dataset.pick];
      blink.style.setProperty('--o0', order.indexOf(0));
      blink.style.setProperty('--o1', order.indexOf(1));
      blink.classList.add('revealed');
      pick.hidden = true; idle.textContent = 'Ready';
      result.innerHTML = chose === 1
        ? 'You picked the crafted page, <b>in 50 milliseconds</b>, before you could read a word. Your customers judge your page the same way.'
        : 'You picked the template this time. Either way, you decided <b>in 50 milliseconds</b>, before you could read a word. So do your customers.';
    });
  }

  /* ---------- Show the math: the receipt prints line by line, total counts up ---------- */
  document.querySelectorAll('.math').forEach((d) => {
    const wrap = d.querySelector('.receipt-wrap');
    const paper = wrap && wrap.firstElementChild;
    if (!paper) return;
    let job = 0;
    d.addEventListener('toggle', async () => {
      const mine = ++job;
      if (!d.open || reduced) { wrap.style.height = ''; return; }
      const lines = [...paper.querySelectorAll('.r-head, .r-meta, .r-sub, dl > div, .r-foot')];
      const totalDd = paper.querySelector('.total dd');
      const final = totalDd ? totalDd.textContent : '';
      const target = +final.replace(/[^0-9]/g, '');
      wrap.style.height = '0px';
      await new Promise((r) => setTimeout(r, 120));
      for (const line of lines) {
        if (mine !== job) return;
        const bottom = line.getBoundingClientRect().bottom - paper.getBoundingClientRect().top + 8;
        wrap.style.height = bottom + 'px';
        if (line.classList.contains('total') && totalDd && target) {
          const t0 = performance.now();
          await new Promise((done) => {
            const tick = () => {
              const k = Math.min(1, (performance.now() - t0) / 650);
              totalDd.textContent = '$' + Math.round(target * (1 - Math.pow(1 - k, 3))).toLocaleString('en-US');
              k < 1 && mine === job ? setTimeout(tick, 16) : done();
            };
            tick();
          });
          totalDd.textContent = final;
        } else {
          await new Promise((r) => setTimeout(r, line.matches('dl > div') ? 170 : 110));
        }
      }
      if (mine !== job) return;
      wrap.style.height = paper.offsetHeight + 'px';
      setTimeout(() => { if (mine === job) wrap.style.height = ''; }, 200);
    });
  });

  /* ---------- Pause motion: a switch for people who'd rather the page sat still ---------- */
  const motion = document.getElementById('motion');
  if (motion) {
    if (osReduced) motion.parentElement.remove();
    else {
      motion.textContent = paused ? 'Play motion' : 'Pause motion';
      motion.setAttribute('aria-pressed', String(paused));
      motion.addEventListener('click', () => {
        try { localStorage.setItem('fogline-motion', paused ? 'on' : 'off'); } catch (e) { /* private mode */ }
        location.reload();
      });
    }
  }
})();
