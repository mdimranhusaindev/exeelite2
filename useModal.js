import { useEffect, useRef } from 'react';

// Same open/close behaviour as the old popups: display:flex -> .active (fade in),
// remove .active -> after 300ms display:none and the page can scroll again.
export function useModal(open, onClose) {
  const ref = useRef(null);
  const timer = useRef(0);
  const first = useRef(true);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open) {
      clearTimeout(timer.current);
      el.style.display = 'flex';
      el.offsetHeight; // reflow
      el.classList.add('active');
      document.body.style.overflow = 'hidden';
    } else if (!first.current) {
      el.classList.remove('active');
      timer.current = setTimeout(() => {
        el.style.display = 'none';
        document.body.style.overflow = '';
      }, 300);
    }
    first.current = false;
  }, [open]);

  useEffect(() => {
    if (!onClose) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => () => clearTimeout(timer.current), []);
  return ref;
}
