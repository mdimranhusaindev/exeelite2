import { useEffect, useRef, useState } from 'react';

const svg = (p) => '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
const ICONS = {
  pc: svg('<rect x="2.5" y="3.5" width="19" height="13" rx="2"/><path d="M8 21h8M12 16.5V21"/>'),
  nonroot: svg('<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 5.5h3M11 18.5h2"/>'),
  root: svg('<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.7-8.7M16 7l3 3M14 9l2 2"/>'),
  iphone: svg('<path fill="currentColor" stroke="none" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/>'),
};
const LABELS = { pc: 'PC', nonroot: 'Non Root', root: 'Root', iphone: 'iPhone' };
const TABS = [['nonroot', 'Non Root'], ['root', 'Root'], ['iphone', 'iPhone'], ['pc', 'PC']];

// scroll-reveal (adds the "active" class once the element is on screen)
export function useReveal() {
  const ref = useRef(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => { if (entry.isIntersecting) setActive(true); });
    }, { threshold: 0.1, rootMargin: '0px 0px -100px 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, active, setActive];
}

// 3D tilt effect
export const tiltHandlers = {
  onMouseMove(e) {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const rotateX = ((y - centerY) / centerY) * -10;
    const rotateY = ((x - centerX) / centerX) * 10;
    const glare = el.querySelector('.tilt-glare');
    const glareX = (x / rect.width) * 100;
    const glareY = (y / rect.height) * 100;
    el.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.02, 1.02, 1.02)`;
    if (glare) {
      glare.style.background = `radial-gradient(circle at ${glareX}% ${glareY}%, rgba(255, 255, 255, 0.3), transparent 60%)`;
      glare.style.opacity = '1';
    }
  },
  onMouseLeave(e) {
    const el = e.currentTarget;
    const glare = el.querySelector('.tilt-glare');
    el.style.transform = 'perspective(1000px) rotateX(0) rotateY(0) scale3d(1, 1, 1)';
    if (glare) glare.style.opacity = '0';
  },
};

function ProductCard({ p, tab, onBuy, onContact }) {
  const cats = [p.category, ...(p.alsoIn || [])];
  const catAttr = cats.join(' ');
  const match = cats.includes(tab);
  const hidden = match ? '' : ' is-hidden';
  const [ref, revealed, setRevealed] = useReveal();
  useEffect(() => { if (match) setRevealed(true); }, [match, setRevealed]); // make sure the reveal animation shows it
  const active = revealed ? ' active' : '';

  if (p.type === 'coming') {
    return (
      <div className={'product-coming-soon' + hidden} data-category={catAttr}>
        <h3>{p.title}</h3>
        <p>{p.description}</p>
        <button className="buy-btn" onClick={() => onContact(null)}>Contact Us</button>
      </div>
    );
  }

  const showOnCard = p.prices.filter((x) => x.card !== false);
  const outOfStock = p.inStock === false;
  const plans = p.prices.map((x) => ({ d: x.duration, p: x.price, l: x.link || '' }));
  const badgeKey = LABELS[catAttr] ? catAttr : null;

  return (
    <div
      ref={ref}
      className={'product-card tilt-card' + (p.highlight ? ' border' : '') + (outOfStock ? ' out-of-stock' : '') + hidden + ' reveal' + active}
      data-category={catAttr}
      onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-10px)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.transform = ''; tiltHandlers.onMouseLeave(e); }}
      onMouseMove={tiltHandlers.onMouseMove}
    >
      {outOfStock ? <span className="stock-badge">Out of Stock</span> : null}
      {p.video ? (
        <div className="video-container">
          <iframe width="100%" height="200" src={`https://www.youtube.com/embed/${p.video}?autoplay=1&mute=1`}
            title="YouTube video player" frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin" allowFullScreen></iframe>
        </div>
      ) : null}
      <h3>{p.title}</h3>
      <p>{p.description}</p>
      <div className="price-options">
        {showOnCard.map((x, i) => (
          <div className="price-option" key={i}>
            <span className="duration">{x.duration}</span>
            <span className="price">{x.price}</span>
          </div>
        ))}
      </div>
      {outOfStock
        ? <button className="buy-btn is-soldout" type="button" disabled aria-disabled="true">Out of Stock</button>
        : <button className="buy-btn" onClick={() => onBuy({ title: p.title, plans })}>Buy Now</button>}
      <div className="tilt-glare"></div>
      {badgeKey ? (
        <span className="card-badge" dangerouslySetInnerHTML={{ __html: ICONS[badgeKey] + '<span>' + LABELS[badgeKey] + '</span>' }} />
      ) : null}
    </div>
  );
}

export default function Products({ products, onBuy, onContact }) {
  const [tab, setTab] = useState('nonroot');
  return (
    <section id="products" className="products">
      <div className="container">
        <div className="section-header">
          <h2 className="section-title">Panel Overview</h2>
          <div className="title-underline"></div>
        </div>
        <div className="product-tabs" role="tablist">
          {TABS.map(([key, label]) => (
            <button key={key} className={'product-tab' + (tab === key ? ' active' : '')} role="tab"
              data-tab={key} onClick={() => setTab(key)}>{label}</button>
          ))}
        </div>
        <div className="product-grid">
          {products.map((p) => <ProductCard key={p.id} p={p} tab={tab} onBuy={onBuy} onContact={onContact} />)}
        </div>
      </div>
    </section>
  );
}
