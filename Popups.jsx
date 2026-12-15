import { useEffect, useRef, useState, useCallback } from 'react';
import { useModal } from './useModal.js';
import { CDiscordIcon, CWaIcon, CTgIcon, CPayIcon } from './icons.jsx';

export const isUrl = (v) => /^https?:\/\//i.test(v || '');

export function LoginPopup({ open, onClose, errMsg, googleSlotRef }) {
  const ref = useModal(open, onClose);
  return (
    <div id="loginPopup" className="contact-popup" ref={ref}>
      <div className="popup-overlay" onClick={onClose}></div>
      <div className="popup-content login-popup">
        <button className="popup-close" type="button" onClick={onClose}>×</button>
        <h2 className="popup-title">Login required</h2>
        <p className="popup-subtitle">Sign in with your Google (Gmail) account to see the whole website.</p>
        <div className="g-slot" data-google-btn ref={googleSlotRef}></div>
        <p className="auth-note">We only use your name, email and profile photo.</p>
        <p className="auth-err" data-auth-err>{errMsg}</p>
      </div>
    </div>
  );
}

export function MemberPopups({ s, user, contactOpen, planCard, onCloseContact, onClosePlan, onOpenContact, onOpenPlan, currentCardRef }) {
  const contactRef = useModal(contactOpen, onCloseContact);
  const planRef = useModal(!!planCard, onClosePlan);
  const [obNote, setObNote] = useState(false);
  const obTimer = useRef(0);
  useEffect(() => () => clearTimeout(obTimer.current), []);

  // Adds the logged-in visitor's Gmail right after the "?" of the payment link
  // (if the link already contains a "?", the email is added after "&" instead)
  const withEmail = (link) => {
    const email = user && user.email;
    if (!isUrl(link) || !email) return link;
    const base = link.split('#')[0].replace(/[?&]$/, '');
    return base + (base.includes('?') ? '&' : '?') + email;
  };

  // "Online Buy" button inside the contact popup
  const openOnlineBuy = () => {
    const card = currentCardRef.current;
    const plans = card ? card.plans : [];
    if (card && plans.length) {
      onCloseContact();
      setTimeout(() => onOpenPlan(card), 320); // wait for the contact popup to finish closing
      return;
    }
    if (isUrl(s.onlineBuy)) {
      window.open(withEmail(s.onlineBuy), '_blank', 'noopener');
      return;
    }
    setObNote(true);
    clearTimeout(obTimer.current);
    obTimer.current = setTimeout(() => setObNote(false), 3000);
  };

  // the plan popup keeps showing the last card while it fades out
  const lastCard = useRef(null);
  if (planCard) lastCard.current = planCard;
  const card = lastCard.current;

  return (
    <>
      {/* Select Plan Popup */}
      <div id="planPopup" className="contact-popup" ref={planRef}>
        <div className="popup-overlay" onClick={onClosePlan}></div>
        <div className="popup-content">
          <button className="popup-close" onClick={onClosePlan}>×</button>
          <h2 className="popup-title">Select Plan</h2>
          <p className="popup-subtitle" id="planSubtitle">{card ? card.title : ''}</p>
          <div className="plan-list" id="planList">
            {card ? card.plans.map((x, i) => {
              const link = withEmail(isUrl(x.l) ? x.l : (isUrl(s.onlineBuy) ? s.onlineBuy : ''));
              const inner = (
                <>
                  <span className="plan-info">
                    <span className="plan-duration">{x.d}</span>
                    <span className="plan-sub">{link ? 'Instant Access' : 'Contact to buy'}</span>
                  </span>
                  <span className="plan-price">{x.p}</span>
                </>
              );
              return link
                ? <a key={i} className="plan-item" href={link} target="_blank" rel="noopener">{inner}</a>
                : <button key={i} type="button" className="plan-item no-link"
                    onClick={() => { onClosePlan(); setTimeout(onOpenContact, 320); }}>{inner}</button>;
            }) : null}
          </div>
          <button type="button" className="plan-contact" onClick={() => { onClosePlan(); onOpenContact(); }}>Contact Us instead</button>
        </div>
      </div>

      {/* Contact Popup Modal */}
      <div id="contactPopup" className="contact-popup" ref={contactRef}>
        <div className="popup-overlay" onClick={onCloseContact}></div>
        <div className="popup-content">
          <button className="popup-close" onClick={onCloseContact}>×</button>
          <h2 className="popup-title">Contact Us to Buy</h2>
          <p className="popup-subtitle">Choose your preferred platform to get in touch</p>
          <div className="contact-options">
            <a href={s.discord} className="contact-option discord" target="_blank">
              <div className="contact-icon"><CDiscordIcon /></div>
              <div className="contact-info"><h3>Discord</h3><p>Join our server</p></div>
            </a>
            <a href={s.whatsapp} className="contact-option whatsapp" target="_blank">
              <div className="contact-icon"><CWaIcon /></div>
              <div className="contact-info"><h3>WhatsApp</h3><p>Chat with us</p></div>
            </a>
            <a href={s.telegram} className="contact-option telegram" target="_blank">
              <div className="contact-icon"><CTgIcon /></div>
              <div className="contact-info"><h3>Telegram</h3><p>Message us</p></div>
            </a>
            <button type="button" id="onlineBuyOption" className="contact-option online-buy" onClick={openOnlineBuy}>
              <div className="contact-icon"><CPayIcon /></div>
              <div className="contact-info">
                <h3>Online Buy</h3>
                <p>{obNote ? 'Auto payment not available for this item yet — contact us below' : 'Pay instantly via Online Payment'}</p>
              </div>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
