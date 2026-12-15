import { useEffect, useLayoutEffect } from 'react';

// Page-wide effects from the old script.js (scroll progress bar, gradient angle,
// click ripple, Konami egg, smooth scroll, body fade-in ...).
export function useSiteEffects({ onLockedClick }) {
  // body + hero fade-in
  useLayoutEffect(() => {
    document.body.style.opacity = '0';
    const heroContent = document.querySelector('.hero-content');
    if (heroContent) heroContent.style.opacity = '0';
    const t1 = setTimeout(() => {
      document.body.style.transition = 'opacity 0.5s ease';
      document.body.style.opacity = '1';
    }, 100);
    const t2 = setTimeout(() => {
      if (heroContent) {
        heroContent.style.transition = 'opacity 1s ease';
        heroContent.style.opacity = '1';
      }
    }, 300);
    window.scrollTo(0, 0);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  useEffect(() => {
    const off = [];
    const on = (t, ev, fn, opts) => { t.addEventListener(ev, fn, opts); off.push(() => t.removeEventListener(ev, fn, opts)); };

    // click ripple
    on(document, 'mousedown', (event) => {
      const ripple = document.createElement('div');
      ripple.className = 'cursor-ripple';
      ripple.style.left = event.clientX + 'px';
      ripple.style.top = event.clientY + 'px';
      document.body.appendChild(ripple);
      setTimeout(() => ripple.remove(), 600);
    });

    // scroll progress bar
    let scrollTicking = false;
    let progressBar = null;
    function updateScrollProgress() {
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      const scrollHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      const scrollProgress = (scrollTop / scrollHeight) * 100;
      if (!progressBar) {
        progressBar = document.createElement('div');
        progressBar.className = 'scroll-progress';
        progressBar.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            height: 3px;
            background: linear-gradient(90deg, #087BFF, #00C8FF, #38A5FF);
            z-index: 9999;
            transition: width 0.1s ease;
        `;
        document.body.appendChild(progressBar);
      }
      progressBar.style.width = scrollProgress + '%';
    }
    on(window, 'scroll', () => {
      if (!scrollTicking) {
        window.requestAnimationFrame(() => { updateScrollProgress(); scrollTicking = false; });
        scrollTicking = true;
      }
    });

    // background gradient angle follows the scroll
    let bgAngleQueued = false;
    on(window, 'scroll', () => {
      if (bgAngleQueued) return;
      bgAngleQueued = true;
      requestAnimationFrame(() => {
        bgAngleQueued = false;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
        document.documentElement.style.setProperty('--bg-angle', (135 + p * 60).toFixed(1) + 'deg');
      });
    }, { passive: true });

    // Konami code easter egg
    let konamiCode = [];
    const konamiPattern = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    on(document, 'keydown', (e) => {
      konamiCode.push(e.key);
      konamiCode.splice(-konamiPattern.length - 1, konamiCode.length - konamiPattern.length);
      if (konamiCode.join('') === konamiPattern.join('')) {
        document.body.style.animation = 'rainbow 2s linear infinite';
        const style = document.createElement('style');
        style.textContent = `
            @keyframes rainbow {
                0% { filter: hue-rotate(0deg); }
                100% { filter: hue-rotate(360deg); }
            }
        `;
        document.head.appendChild(style);
        setTimeout(() => { document.body.style.animation = ''; }, 5000);
      }
    });

    // guests: locked links open the login box (capture phase, runs before smooth scroll)
    if (onLockedClick) {
      on(document, 'click', (e) => {
        const el = e.target.closest && e.target.closest('a[href^="#"], [data-login]');
        if (!el) return;
        const href = el.getAttribute('href');
        if (el.hasAttribute('data-login') || ['#products', '#about', '#contact', '#features', '#login'].indexOf(href) !== -1) {
          e.preventDefault();
          e.stopImmediatePropagation();
          onLockedClick();
        }
      }, true);
    }

    // smooth scroll for anchor links
    on(document, 'click', (e) => {
      const anchor = e.target.closest && e.target.closest('a[href^="#"]');
      if (!anchor) return;
      e.preventDefault();
      const href = anchor.getAttribute('href');
      // The hero is position: sticky, so scrollIntoView() thinks it is already
      // visible and does nothing. Going "home" must scroll to the very top.
      if (href === '#' || href === '#home') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const target = document.querySelector(href);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    return () => off.forEach((f) => f());
  }, [onLockedClick]);
}
