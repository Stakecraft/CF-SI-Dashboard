(function () {
  "use strict";
  const svg = document.getElementById("hero-c");
  const hero = svg && svg.closest(".hero");
  if (!svg || !hero) return;
  const NS = "http://www.w3.org/2000/svg";
  const N = 64;                           
  const R = 1, H = 0.27;                      
  const L = R * 280 * Math.PI / 180;         
  const VIEW = 600, DIST = 9;
  const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const polys = [];
  for (let i = 0; i < N; i++) {
    const p = document.createElementNS(NS, "polygon");
    if (i === N - 1) p.setAttribute("class", "cap");
    svg.appendChild(p);
    polys.push(p);
  }
  const ease = x => (x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  function draw(u, t) {
    const e = ease(u);
    const k = (1 - e) / R + 1e-4;             
    const line = [];
    for (let i = 0; i < N; i++) {
      const a = k * (i / (N - 1) - .5) * L;
      line.push({ x: (1 - Math.cos(a)) / k, y: -Math.sin(a) / k, nx: Math.cos(a), ny: Math.sin(a) });
    }
    const mx = line.reduce((s, p) => s + p.x, 0) / N;        
    const drift = still ? 0 : Math.sin(t / 2000) * .04;
    const yaw = -0.8 + e * 0.55 + drift;                       
    const pitch = -0.3 - e * 0.9 + drift * .5;                 
    const scale = 165 * (1 + e * 0.8);                         
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const out = line.map((p, i) => {
      let depth = 0;
      const pts = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([m, z]) => {
        const x = p.x - mx + H * m * p.nx, y = p.y + H * m * p.ny, zz = H * z;
        const x1 = x * cyw + zz * syw, z1 = -x * syw + zz * cyw;        
        const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;             
        depth += z2;
        const f = scale * DIST / (DIST - z2);
        return `${(VIEW / 2 + x1 * f).toFixed(1)},${(VIEW / 2 - y2 * f).toFixed(1)}`;
      }).join(" ");
      return { i, pts, depth };
    });
    out.sort((a, b) => a.depth - b.depth).forEach(o => {
      polys[o.i].setAttribute("points", o.pts);
      svg.appendChild(polys[o.i]);
    });
    svg.style.opacity = (1 - Math.pow(u, 1.3)).toFixed(3);
  }
  const progress = () => {
    const r = hero.getBoundingClientRect();
    return Math.min(1, Math.max(0, -r.top / (r.height * 0.85)));
  };
  let visible = true, last = 0, raf = 0, lastU = -1;
  const frame = now => {
    raf = 0;
    if (!visible) return;
    const u = progress();
    if (u !== lastU || (!still && now - last >= 33)) { last = now; lastU = u; draw(u, now); }
    if (!still) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  draw(progress(), 0);
  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", kick);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }).observe(hero);
  }
  document.addEventListener("visibilitychange", () => { visible = !document.hidden; if (visible) kick(); });
  kick();
})();
