import { useEffect, useRef, useState } from 'react';
import { SyncIcon, BoltIcon, LockIcon, FbIcon, WaIcon, DiscordIcon, TgIcon } from './icons.jsx';
import { useReveal, tiltHandlers } from './Products.jsx';

export function Locked({ errMsg, googleSlotRef }) {
  return (
    <div className="page-cover locked-cover" id="locked">
      <div className="locked-card">
        <div className="lock-icon" aria-hidden="true"><LockIcon /></div>
        <h2>Login to unlock the full site</h2>
        <p>Products, prices, about and contact are available to members. Sign in with your Google (Gmail) account — it is free and takes a few seconds.</p>
        <div className="g-slot" data-google-btn ref={googleSlotRef}></div>
        <p className="auth-note">We only use your name, email and profile photo.</p>
        <p className="auth-err" data-auth-err>{errMsg}</p>
      </div>
    </div>
  );
}

function Feature({ icon, title, text }) {
  const [ref, active] = useReveal();
  return (
    <div ref={ref} className={'feature skill-category tilt-card reveal' + (active ? ' active' : '')}
      onMouseMove={tiltHandlers.onMouseMove} onMouseLeave={tiltHandlers.onMouseLeave}>
      <div className="category-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{text}</p>
      <div className="tilt-glare"></div>
    </div>
  );
}

export function Features() {
  return (
    <section id="features" className="overview">
      <div className="container">
        <div className="section-header">
          <h2 className="section-title">Why Choose Us?</h2>
          <div className="title-underline"></div>
        </div>
        <div className="features">
          <Feature icon={<SyncIcon />} title="Regular Updates"
            text="Lifetime updates to ensure compatibility with game patches and new versions." />
          <Feature icon={<BoltIcon />} title="24/7 Support"
            text="Round-the-clock customer support to help with installation and troubleshooting." />
        </div>
      </div>
    </section>
  );
}

// stat that counts up when it scrolls into view (a non-numeric value is left as it is)
function StatItem({ value, label, counter }) {
  const ref = useRef(null);
  const [revealed, setRevealed] = useState(false);
  const [text, setText] = useState(value);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reveal = new IntersectionObserver((entries) => {
      entries.forEach((entry) => { if (entry.isIntersecting) setRevealed(true); });
    }, { threshold: 0.1, rootMargin: '0px 0px -100px 0px' });
    reveal.observe(el);

    let counted = false;
    let timer = 0;
    const stats = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting || counted) return;
        counted = true;
        if (!counter) return; // e.g. the "24/7" tile has no counter
        const targetValue = value.replace('+', '');
        if (isNaN(parseInt(targetValue))) return;
        const target = parseInt(targetValue);
        setText('0+');
        let start = 0;
        const increment = target / (2000 / 16);
        timer = setInterval(() => {
          start += increment;
          if (start >= target) { setText(target + '+'); clearInterval(timer); }
          else setText(Math.floor(start) + '+');
        }, 16);
      });
    }, { threshold: 0.5 });
    stats.observe(el);

    return () => { reveal.disconnect(); stats.disconnect(); clearInterval(timer); };
  }, [value, counter]);

  return (
    <div ref={ref} className={'stat-item reveal' + (revealed ? ' active' : '')}>
      <div className={counter ? 'stat-number' : 'support'}>{text}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export function About({ s }) {
  const [ref, active] = useReveal();
  return (
    <section id="about" className="about">
      <div className="container">
        <div className="section-header">
          <h2 className="section-title">About Us</h2>
          <div className="title-underline"></div>
        </div>
        <div ref={ref} className={'about-content reveal' + (active ? ' active' : '')}>
          <div className="about-image-container">
            <div className="about-image-wrapper">
              <div className="image-placeholder">
                <img src="/logo.webp" alt="" />
              </div>
              <div className="floating-shapes">
                <div className="shape shape-1"></div>
                <div className="shape shape-2"></div>
                <div className="shape shape-3"></div>
              </div>
            </div>
          </div>
          <div className="about-text">
            <h3> EXE Elite</h3>
            <p>Your Trusted Destination for Premium Panels &amp; Services.</p>
            <p>Explore a wide range of panels, resell opportunities, and professional setup assistance. We help you get started with easy installation, configuration, and dedicated technical support.</p>
            <div className="stats-grid">
              <StatItem value={s.statApps} label="Applications" counter />
              <StatItem value={s.statCustomers} label="Happy Customers" counter />
              <StatItem value={s.statSupport} label="Support" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Footer({ s, member }) {
  return (
    <footer className="pz-footer" id="contact">
      <div className="pz-footer-inner">
        <a href="#home" className="pz-footer-brand" aria-label="EXE Elite">
          <img src="/logo.webp" alt="EXE Elite logo" className="pz-footer-logo" />
          <span className="pz-footer-name">EXE Elite</span>
          <span className="pz-footer-slogan">Premium Panel Shop</span>
        </a>

        <p className="pz-footer-copy">{s.footerCopy}</p>

        {member ? (
          <div className="pz-footer-social">
            <a href={s.facebook} target="_blank" rel="noopener" aria-label="Facebook" title="Facebook"><FbIcon /></a>
            <a href={s.whatsapp} target="_blank" rel="noopener" aria-label="WhatsApp" title="WhatsApp"><WaIcon /></a>
            <a href={s.discord} target="_blank" rel="noopener" aria-label="Discord" title="Discord"><DiscordIcon /></a>
            <a href={s.telegram} target="_blank" rel="noopener" aria-label="Telegram" title="Telegram"><TgIcon /></a>
          </div>
        ) : null}
      </div>
    </footer>
  );
}
