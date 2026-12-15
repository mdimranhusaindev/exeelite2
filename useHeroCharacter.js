import { useEffect } from 'react';

// ===== Hero character: drag her - she snaps to an object like a magnet; a refresh puts her back =====
// (ported 1:1 from the old script.js)
const PERCHES = [
  { sel: '.hero-title .name', text: true },
  { sel: '.greeting', text: true },
  { sel: '.typing-container .typing-text', text: true },
  { sel: '.hero-description', text: true },
  { sel: '.hero-buttons .btn', text: false },
  { sel: '.hero-slider', text: false },
  { sel: '.offer', text: false },
];

function perchRect(el, text) {
  if (!text) return el.getBoundingClientRect();
  const range = document.createRange();
  range.selectNodeContents(el);
  const rs = Array.prototype.filter.call(range.getClientRects(), (r) => r.width > 1 && r.height > 1);
  if (!rs.length) return el.getBoundingClientRect();
  const top = Math.min.apply(null, rs.map((r) => r.top));
  const line = rs.filter((r) => Math.abs(r.top - top) < 8);
  const left = Math.min.apply(null, line.map((r) => r.left));
  const right = Math.max.apply(null, line.map((r) => r.right));
  const bottom = Math.max.apply(null, line.map((r) => r.bottom));
  return { left, right, top, bottom, width: right - left, height: bottom - top };
}

const SX = 0.25, SY = 0.52; // her "seat" inside the picture (fraction of width / height)

export function useHeroCharacter() {
  useEffect(() => {
    try { localStorage.removeItem('pz-hero-character-pos'); } catch (e) { /* ignore */ }

    const wrap = document.querySelector('.hero-character');
    const img = wrap && wrap.querySelector('img[alt]:not([alt=""])');
    if (!wrap || !img) return;
    const seat = wrap.parentElement;
    const root = document.documentElement;

    const off = [];
    const on = (t, ev, fn, opts) => { t.addEventListener(ev, fn, opts); off.push(() => t.removeEventListener(ev, fn, opts)); };

    let x = 0, y = 0;
    let dragging = false, anim = 0;
    let perched = null, prevPerched = null;
    let x0 = 0, y0 = 0, sx = 0, sy = 0, ox = 0, oy = 0, rect0 = null;
    let ready = null;
    let blockClickUntil = 0;
    let followId = 0;

    function apply() { wrap.style.translate = x + 'px ' + y + 'px'; }

    function placeHome() {
      if (window.innerWidth <= 768) { wrap.style.left = ''; wrap.style.right = ''; return; }
      const name = seat.querySelector('.name');
      const W = wrap.offsetWidth, H = wrap.offsetHeight;
      if (!name || !W) return;
      const range = document.createRange();
      range.selectNodeContents(name);
      const rects = Array.prototype.filter.call(range.getClientRects(), (r) => r.width > 1);
      if (!rects.length) return;
      const top = Math.min.apply(null, rects.map((r) => r.top));
      const end = Math.max.apply(null, rects.filter((r) => Math.abs(r.top - top) < 8).map((r) => r.right));
      wrap.style.right = 'auto';
      wrap.style.left = (end - seat.getBoundingClientRect().left - SX * W - 0.045 * H) + 'px';
    }
    placeHome();
    on(img, 'load', placeHome);
    on(window, 'resize', placeHome);
    on(window, 'load', placeHome);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeHome);
    let ro = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(placeHome); ro.observe(seat); ro.observe(wrap); }

    function base() {
      const p = seat.getBoundingClientRect();
      return { l: p.left + wrap.offsetLeft, t: p.top + wrap.offsetTop, w: wrap.offsetWidth, h: wrap.offsetHeight };
    }
    function seatPoint(b, dx, dy) { return { x: b.l + dx + SX * b.w, y: b.t + dy + SY * b.h }; }
    function offsetFor(b, px, py) { return { x: px - (b.l + SX * b.w), y: py - (b.t + SY * b.h) }; }

    function perchPoint(el, text, curX) {
      const r = perchRect(el, text);
      if (!r.width || !r.height) return null;
      const px = Math.min(Math.max(curX, r.left + 10), r.right - 10);
      return { el, text, px, py: r.top, u: (px - r.left) / r.width };
    }
    function nearest(b, cur) {
      const radius = Math.max(150, b.h * 0.5);
      let best = null, bestD = radius;
      PERCHES.forEach((pc) => {
        document.querySelectorAll(pc.sel).forEach((el) => {
          const p = perchPoint(el, pc.text, cur.x);
          if (!p) return;
          const d = Math.hypot(cur.x - p.px, cur.y - p.py);
          if (d < bestD) { bestD = d; best = p; }
        });
      });
      return best;
    }
    function setReady(p) {
      const el = p ? p.el : null;
      if (ready && ready.el !== el) ready.el.classList.remove('pz-perch-ready');
      if (el) el.classList.add('pz-perch-ready');
      ready = p;
    }

    function animateTo(tx, ty, done) {
      cancelAnimationFrame(anim);
      const fx = x, fy = y, t0 = performance.now(), dur = 450;
      (function step(now) {
        const t = Math.min(1, (now - t0) / dur), k = t - 1;
        const e = 1 + 2.4 * k * k * k + 1.4 * k * k; // ease-out-back
        x = fx + (tx - fx) * e; y = fy + (ty - fy) * e; apply();
        if (t < 1) anim = requestAnimationFrame(step);
        else { anim = 0; x = tx; y = ty; apply(); if (done) done(); }
      })(t0);
    }

    let ctx = null;
    function prepare() {
      try {
        const cv = document.createElement('canvas');
        cv.width = img.naturalWidth; cv.height = img.naturalHeight;
        ctx = cv.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        ctx.getImageData(0, 0, 1, 1);
      } catch (e) { ctx = null; }
    }
    if (img.complete && img.naturalWidth) prepare(); else on(img, 'load', prepare);

    function hit(cx, cy) {
      const r = wrap.getBoundingClientRect();
      if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return false;
      if (!ctx) return true;
      try {
        const px = Math.floor((cx - r.left) / r.width * img.naturalWidth);
        const py = Math.floor((cy - r.top) / r.height * img.naturalHeight);
        return ctx.getImageData(px, py, 1, 1).data[3] > 24;
      } catch (e) { return true; }
    }

    function start(cx, cy) {
      cancelAnimationFrame(anim); anim = 0;
      dragging = true;
      prevPerched = perched; perched = null;
      x0 = x; y0 = y;
      sx = cx; sy = cy; ox = x; oy = y;
      rect0 = wrap.getBoundingClientRect();
      wrap.classList.add('is-dragging');
      root.classList.add('pz-char-drag');
      root.classList.remove('pz-char-hover');
    }
    function move(cx, cy) {
      let dx = cx - sx, dy = cy - sy;
      const keep = 60;
      dx = Math.min(Math.max(dx, keep - rect0.right), window.innerWidth - keep - rect0.left);
      dy = Math.min(Math.max(dy, keep - rect0.bottom), window.innerHeight - keep - rect0.top);
      let nx = ox + dx, ny = oy + dy;
      const b = base();
      const target = nearest(b, seatPoint(b, nx, ny));
      setReady(target);
      if (target) {
        const t = offsetFor(b, target.px, target.py);
        nx += (t.x - nx) * 0.35; ny += (t.y - ny) * 0.35;
      }
      x = nx; y = ny; apply();
    }
    function end() {
      if (!dragging) return;
      dragging = false;
      wrap.classList.remove('is-dragging');
      root.classList.remove('pz-char-drag');
      blockClickUntil = Date.now() + 400;
      const target = ready;
      setReady(null);
      if (target) {
        const t = offsetFor(base(), target.px, target.py);
        animateTo(t.x, t.y, () => { perched = { el: target.el, text: target.text, u: target.u }; });
        perched = { el: target.el, text: target.text, u: target.u };
      } else {
        animateTo(x0, y0);
        perched = prevPerched;
      }
    }

    (function follow() {
      if (perched && !dragging && !anim) {
        const r = perchRect(perched.el, perched.text);
        if (r.width && r.height) {
          const t = offsetFor(base(), r.left + perched.u * r.width, r.top);
          if (Math.abs(t.x - x) > 0.5 || Math.abs(t.y - y) > 0.5) { x = t.x; y = t.y; apply(); }
        }
      }
      followId = requestAnimationFrame(follow);
    })();

    on(document, 'mousedown', (e) => {
      if (e.button !== 0 || !hit(e.clientX, e.clientY)) return;
      e.preventDefault();
      start(e.clientX, e.clientY);
    }, true);
    on(document, 'mousemove', (e) => {
      if (dragging) { e.preventDefault(); move(e.clientX, e.clientY); return; }
      root.classList.toggle('pz-char-hover', hit(e.clientX, e.clientY));
    }, true);
    on(document, 'mouseup', end, true);
    on(window, 'blur', end);

    on(document, 'touchstart', (e) => {
      const t = e.touches[0];
      if (e.touches.length !== 1 || !hit(t.clientX, t.clientY)) return;
      e.preventDefault();
      start(t.clientX, t.clientY);
    }, { passive: false, capture: true });
    on(document, 'touchmove', (e) => {
      if (!dragging) return;
      e.preventDefault();
      move(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false, capture: true });
    on(document, 'touchend', end, true);
    on(document, 'touchcancel', end, true);

    on(document, 'click', (e) => {
      if (Date.now() < blockClickUntil || hit(e.clientX, e.clientY)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    return () => {
      off.forEach((f) => f());
      cancelAnimationFrame(followId);
      cancelAnimationFrame(anim);
      if (ro) ro.disconnect();
      root.classList.remove('pz-char-drag', 'pz-char-hover');
    };
  }, []);
}
