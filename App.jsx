import { useCallback, useEffect, useRef, useState } from 'react';
import Hero from './Hero.jsx';
import Products from './Products.jsx';
import { Locked, Features, About, Footer } from './Sections.jsx';
import { LoginPopup, MemberPopups } from './Popups.jsx';
import { useSiteEffects } from './useSiteEffects.js';

function post(url, body) {
  return fetch(url, {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  }).then((r) => r.json().catch(() => ({})).then((j) => ({ ok: r.ok, data: j })));
}

function NavAuth({ user }) {
  if (!user) return <button type="button" className="auth-btn" data-login>Login</button>;
  const logout = (e) => {
    e.preventDefault();
    if (window.google && window.google.accounts && window.google.accounts.id) window.google.accounts.id.disableAutoSelect();
    post('/api/auth/logout').then(() => { window.location.href = '/'; });
  };
  return (
    <div className="nav-user" title={user.email}>
      {user.picture
        ? <img src={user.picture} alt="" referrerPolicy="no-referrer" />
        : <span className="nav-user-ph">{user.name.slice(0, 1).toUpperCase()}</span>}
      <span className="nav-user-name">{user.name.split(' ')[0]}</span>
      <button type="button" className="auth-btn" onClick={logout}>Logout</button>
    </div>
  );
}

function Site({ data }) {
  const { settings: s, user, products, clientId } = data;
  const member = !!user;

  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [planCard, setPlanCard] = useState(null);
  const [authErr, setAuthErr] = useState('');
  const currentCard = useRef(null); // product whose Buy button was clicked last

  const openLogin = useCallback(() => { setMenuOpen(false); setLoginOpen(true); }, []);
  const closeLogin = useCallback(() => setLoginOpen(false), []);
  useSiteEffects({ onLockedClick: member ? null : openLogin });

  // navbar "scrolled" state
  useEffect(() => {
    let ticking = false, lastScroll = 0;
    const onScroll = () => {
      lastScroll = window.scrollY;
      if (!ticking) {
        window.requestAnimationFrame(() => { setScrolled(lastScroll > 100); ticking = false; });
        ticking = true;
      }
    };
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => { document.title = s.siteTitle; }, [s.siteTitle]);

  /* ---------- Google Sign-In (guests) ---------- */
  const [gsiReady, setGsiReady] = useState(false);
  const slotA = useRef(null), slotB = useRef(null);
  useEffect(() => {
    if (member) return;
    if (!clientId) { setAuthErr('Login is not set up yet. Please contact the site owner.'); return; }
    const onCredential = (resp) => {
      setAuthErr('');
      post('/api/auth/google', { credential: resp.credential }).then((r) => {
        if (r.ok) window.location.href = '/';
        else setAuthErr((r.data && r.data.error) || 'Login failed. Please try again.');
      }).catch(() => setAuthErr('Network error. Please try again.'));
    };
    const sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client';
    sc.async = true; sc.defer = true;
    sc.onload = () => {
      window.google.accounts.id.initialize({ client_id: clientId, callback: onCredential, ux_mode: 'popup', auto_select: false });
      setGsiReady(true);
    };
    sc.onerror = () => setAuthErr('Could not load Google login. Check your internet connection.');
    document.head.appendChild(sc);
  }, [member, clientId]);
  useEffect(() => {
    if (!gsiReady) return;
    [slotA.current, slotB.current].forEach((el) => {
      if (el) window.google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'continue_with', logo_alignment: 'left', width: 300 });
    });
  }, [gsiReady]);

  /* ---------- popups ---------- */
  const openContact = useCallback(() => setContactOpen(true), []);
  const closeContact = useCallback(() => setContactOpen(false), []);
  const closePlan = useCallback(() => setPlanCard(null), []);
  const onBuy = useCallback((card) => { currentCard.current = card; setContactOpen(true); }, []); // Buy Now always opens Contact first
  const onContactOnly = useCallback((card) => { currentCard.current = card; setContactOpen(true); }, []);
  const openPlan = useCallback((card) => {
    if (!card || !card.plans.length) return setContactOpen(true);
    setPlanCard(card);
  }, []);

  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <canvas id="webgl-canvas"></canvas>

      <nav className={'navbar' + (scrolled ? ' scrolled' : '')}>
        <div className="nav-container">
          <div className="logo">
            <a href="#home" style={{ textDecoration: 'none', color: 'inherit' }}>
              <span className="logo-text">EXE Elite</span>
              <span className="logo-dot">.</span>
            </a>
          </div>
          <ul className={'nav-menu' + (menuOpen ? ' active' : '')}>
            <li><a href="#home" className="nav-link" onClick={closeMenu}>Home</a></li>
            <li><a href="#products" className="nav-link" onClick={closeMenu}>Products</a></li>
            <li><a href="#about" className="nav-link" onClick={closeMenu}>About</a></li>
            <li><a href="#contact" className="nav-link" onClick={closeMenu}>Contact</a></li>
            {member
              ? <li><a className="free" href={s.freePanel}>Free Panel</a></li>
              : <li><a className="free" href="#login" data-login>Free Panel</a></li>}
            <li className="nav-auth"><NavAuth user={user} /></li>
          </ul>
          <div className={'hamburger' + (menuOpen ? ' active' : '')} onClick={() => setMenuOpen((v) => !v)}>
            <span></span>
            <span></span>
            <span></span>
          </div>
        </div>
      </nav>

      <main>
        <Hero s={s} />
        {member ? (
          <div className="page-cover">
            <Features />
            <Products products={products} onBuy={onBuy} onContact={onContactOnly} />
            <About s={s} />
          </div>
        ) : <Locked errMsg={authErr} googleSlotRef={slotA} />}
      </main>

      <Footer s={s} member={member} />

      {member ? (
        <MemberPopups s={s} user={user} contactOpen={contactOpen} planCard={planCard}
          onCloseContact={closeContact} onClosePlan={closePlan} onOpenContact={openContact}
          onOpenPlan={openPlan} currentCardRef={currentCard} />
      ) : (
        <LoginPopup open={loginOpen} onClose={closeLogin} errMsg={authErr} googleSlotRef={slotB} />
      )}
    </>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch('/api/site', { credentials: 'same-origin' })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then(setData)
      .catch(() => setFailed(true));
  }, []);
  if (failed) return <p style={{ color: '#fff', textAlign: 'center', marginTop: '20vh' }}>Could not load the site. Please refresh.</p>;
  if (!data) return null;
  return <Site data={data} />;
}
