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

  /* ---------- Hero: live fog over the Cascades (WebGL) ---------- */
  const canvas = document.getElementById('fog');
  const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false });
  if (gl) {
    const vs = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
    const fs = `
      precision highp float;
      uniform vec2 r; uniform float t; uniform float s; uniform vec2 m;
      float h1(float n){ return fract(sin(n)*43758.5453); }
      float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(h1(i), h1(i+1.), f); }
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h2(i), h2(i+vec2(1.,0.)), f.x), mix(h2(i+vec2(0.,1.)), h2(i+vec2(1.,1.)), f.x), f.y); }
      float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*n2(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return v; }
      float ridge(float x, float seed){ float v=0., a=.5, f=1.;
        for(int i=0;i<6;i++){ float n = n1(x*f+seed); v += a*(1.-abs(n*2.-1.)); f*=2.07; a*=.47; } return v; }
      void main(){
        vec2 uv = gl_FragCoord.xy / r;
        float asp = r.x / r.y;
        vec2 p = vec2(uv.x*asp, uv.y);
        float lift = clamp(s, 0., 1.);

        // sky: deep evergreen night warming toward a low cedar glow
        vec3 top = vec3(.045,.068,.062), low = vec3(.30,.34,.32);
        vec3 col = mix(low, top, smoothstep(.25, 1., uv.y));
        vec2 sun = vec2(asp*.74 + m.x*.02, .63 + m.y*.01);
        float g = exp(-length((p - sun)*vec2(1., 1.5))*3.2);
        col += vec3(.95,.52,.30) * g * (.16 + lift*.10);

        // a distant volcano, like Rainier on a clear day
        float vx = (p.x - asp*.30);
        float volc = .58 + .17*exp(-vx*vx*9.) - .02*n1(p.x*30.);
        float vm = smoothstep(volc+.002, volc-.002, uv.y);
        vec3 vcol = mix(vec3(.42,.46,.45), vec3(.80,.82,.80), smoothstep(volc-.06, volc, uv.y));
        col = mix(col, vcol, vm * (.35 + lift*.35));

        for (int i = 0; i < 5; i++) {
          float fi = float(i);
          float par = 1. + fi*.6;
          float x = p.x*(1.1 + fi*.45) + m.x*.015*par + fi*13.1;
          float base = .56 - fi*.095;
          float y = base + (.22 - fi*.025) * (ridge(x, fi*7.31) - .55);
          // evergreen fringe on nearer ridges
          y += (fi > 1.5 ? .012*(fi-1.) : 0.) * pow(n1(p.x*(160.+fi*40.)), 3.);
          vec3 lc = mix(vec3(.25,.30,.28), vec3(.035,.055,.048), fi/4.);
          float msk = smoothstep(y+.0015, y-.0015, uv.y);
          col = mix(col, lc, msk);

          // valley fog hugging the base of each ridge — it lifts as you scroll
          float d = fbm(vec2(p.x*1.6 + t*.018*(1.+fi*.35), uv.y*3.2 - t*.006) + fi*4.1);
          float band = exp(-pow((uv.y - (y - .05 - lift*.04))/(.10 + fi*.012), 2.));
          float amt = band * smoothstep(.25, .75, d) * (.75 - fi*.08) * (1. - lift*.92);
          col = mix(col, vec3(.78,.81,.79), clamp(amt, 0., 1.));
        }

        // high drifting veil over everything that burns off with scroll
        float veil = fbm(p*1.3 + vec2(t*.012, 0.));
        col = mix(col, vec3(.70,.74,.72), smoothstep(.45, .9, veil) * .35 * (1. - lift));

        // the fog line: a hairline of cedar light along the horizon
        float fl = .40 + lift*.05;
        col += vec3(.82,.44,.25) * exp(-abs(uv.y - fl)*900.) * .35 * smoothstep(0., .3, uv.x) * smoothstep(1., .7, uv.x);

        // vignette + grain
        col *= .82 + .18*smoothstep(1.3, .2, length((uv-.5)*vec2(1.2, 1.)));
        col += (h2(gl_FragCoord.xy + fract(t)*100.) - .5) * .03;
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

      let w = 0, hgt = 0, visible = true, lift = 0, mouse = [0, 0], mt = [0, 0];
      const size = () => {
        const dpr = Math.min(devicePixelRatio || 1, innerWidth < 760 ? 1 : 1.5);
        w = Math.floor(canvas.clientWidth * dpr); hgt = Math.floor(canvas.clientHeight * dpr);
        canvas.width = w; canvas.height = hgt; gl.viewport(0, 0, w, hgt);
      };
      size(); addEventListener('resize', size);
      new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }).observe(canvas);
      addEventListener('pointermove', (e) => { mt = [e.clientX / innerWidth - .5, e.clientY / innerHeight - .5]; }, { passive: true });

      const t0 = performance.now(); let raf = 0;
      function frame(now) {
        raf = 0;
        const target = Math.min(1, scrollY / (innerHeight * .75));
        lift += (target - lift) * .08;
        mouse[0] += (mt[0] - mouse[0]) * .04; mouse[1] += (mt[1] - mouse[1]) * .04;
        gl.uniform2f(U.r, w, hgt);
        gl.uniform1f(U.t, reduced ? 12 : (now - t0) / 1000);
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
