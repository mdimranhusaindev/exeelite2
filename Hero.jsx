import { useEffect, useRef, useState } from 'react';
import { useHeroCharacter } from './useHeroCharacter.js';

const DEFAULT_TEXTS = ['Premium Free Fire c', 'Antiban Protection', 'Main ID Safe', 'ESP & Aimbot', 'Lifetime Updates'];
const BG_SRCS = ['/download.webp', '/hero-bg-1.webp', '/hero-bg-2.webp', '/hero-bg-3.webp', '/hero-bg-4.webp'];

function useTyping(typing) {
  const first = (typing || [])[0] || '';
  const [text, setText] = useState(first);
  useEffect(() => {
    const texts = (Array.isArray(typing) && typing.length) ? typing : DEFAULT_TEXTS;
    let textIndex = 0, charIndex = 0, isDeleting = false, typingDelay = 150;
    let timer = 0;
    function typeText() {
      const currentText = texts[textIndex];
      if (isDeleting) {
        setText(currentText.substring(0, charIndex - 1));
        charIndex--;
        typingDelay = 50;
      } else {
        setText(currentText.substring(0, charIndex + 1));
        charIndex++;
        typingDelay = 150;
      }
      if (!isDeleting && charIndex === currentText.length) {
        isDeleting = true;
        typingDelay = 2000;
      } else if (isDeleting && charIndex === 0) {
        isDeleting = false;
        textIndex = (textIndex + 1) % texts.length;
        typingDelay = 500;
      }
      timer = setTimeout(typeText, typingDelay);
    }
    timer = setTimeout(typeText, 1000);
    return () => clearTimeout(timer);
  }, [typing]);
  return text;
}

// Auto crossfade background. Slides whose image file is missing are skipped.
function useBgSlider() {
  const [slides, setSlides] = useState(BG_SRCS);
  const [current, setCurrent] = useState(0);
  const [resolved, setResolved] = useState(false);

  useEffect(() => {
    let pending = BG_SRCS.length;
    const ok = new Set();
    let dead = false;
    BG_SRCS.forEach((src) => {
      const done = (good) => {
        if (good) ok.add(src);
        if (--pending === 0 && !dead) {
          setSlides(BG_SRCS.filter((s) => ok.has(s)));
          setCurrent(0);
          setResolved(true);
        }
      };
      const img = new Image();
      img.onload = () => done(true);
      img.onerror = () => done(false);
      img.src = src;
    });
    return () => { dead = true; };
  }, []);

  useEffect(() => {
    if (!resolved || slides.length < 2) return;
    const id = setInterval(() => setCurrent((c) => (c + 1) % slides.length), 4500);
    return () => clearInterval(id);
  }, [resolved, slides]);

  return { slides, current };
}

const SLIDE_IMGS = ['/s1.webp', '/s2.webp', '/s3.webp', '/s4.webp'];

export default function Hero({ s }) {
  const heroRef = useRef(null);
  const wrapperRef = useRef(null);
  const sliderRef = useRef(null);
  const typed = useTyping(s.typing);
  const { slides: bgSlides, current: bgCurrent } = useBgSlider();
  useHeroCharacter();

  // hero image slider (with a cloned first slide for a seamless loop)
  useEffect(() => {
    const sliderWrapper = wrapperRef.current;
    const slider = sliderRef.current;
    const slides = sliderWrapper.querySelectorAll('.slide');
    if (!sliderWrapper || slides.length === 0) return;

    let currentIndex = 0;
    const totalSlides = slides.length - 1; // last one is the clone
    const slideInterval = 3000;
    let resetTimer = 0;

    function fitHeight() {
      const slide = sliderWrapper.children[currentIndex];
      const img = slide && slide.querySelector('img');
      if (!slider || !img || !img.offsetHeight) return;
      const border = slider.offsetHeight - slider.clientHeight;
      slider.style.height = (img.offsetHeight + border) + 'px';
    }
    sliderWrapper.querySelectorAll('img').forEach((im) => {
      if (!im.complete) im.addEventListener('load', fitHeight);
    });
    window.addEventListener('resize', fitHeight);
    window.addEventListener('load', fitHeight);

    function updateSlider(instant = false) {
      const translateX = -(currentIndex * 100);
      fitHeight();
      if (instant) {
        sliderWrapper.style.transition = 'none';
        sliderWrapper.style.transform = `translateX(${translateX}%)`;
        sliderWrapper.offsetHeight;
        sliderWrapper.style.transition = 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)';
      } else {
        sliderWrapper.style.transform = `translateX(${translateX}%)`;
      }
    }
    function nextSlide() {
      currentIndex++;
      updateSlider();
      if (currentIndex === totalSlides) {
        resetTimer = setTimeout(() => { currentIndex = 0; updateSlider(true); }, 600);
      }
    }
    updateSlider();
    const id = setInterval(nextSlide, slideInterval);
    return () => {
      clearInterval(id);
      clearTimeout(resetTimer);
      window.removeEventListener('resize', fitHeight);
      window.removeEventListener('load', fitHeight);
      sliderWrapper.querySelectorAll('img').forEach((im) => im.removeEventListener('load', fitHeight));
    };
  }, []);

  // Cover-scroll: keep the hero pinned (if taller than the screen, pin once its bottom reaches the screen bottom)
  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    function updateHeroPin() {
      const top = Math.min(0, window.innerHeight - hero.offsetHeight);
      hero.style.top = top + 'px';
    }
    updateHeroPin();
    window.addEventListener('resize', updateHeroPin);
    window.addEventListener('load', updateHeroPin);
    let ro = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(updateHeroPin); ro.observe(hero); }
    return () => {
      window.removeEventListener('resize', updateHeroPin);
      window.removeEventListener('load', updateHeroPin);
      if (ro) ro.disconnect();
    };
  }, []);

  const charImg = (cls, alt) => (
    <img className={cls} src="/character.webp" alt={alt} aria-hidden={alt ? undefined : 'true'}
      width="376" height="588" decoding="async" draggable="false" />
  );

  return (
    <section id="home" className="hero" ref={heroRef}>
      {/* Auto-sliding hero background */}
      <div className="hero-bg-slider">
        {bgSlides.map((src, i) => (
          <div key={src} className={'hero-bg-slide' + (i === bgCurrent ? ' active' : '')}
            style={{ backgroundImage: `url('${src}')` }}></div>
        ))}
      </div>
      <div className="hero-content">
        <div className="hero-text">
          {s.offer ? <span className="offer">{s.offer}</span> : null}
          <span className="greeting">{s.greeting}</span>
          <div className="hero-title-seat">
            {/* Character sits on top of the big title: same image drawn in 5 body parts */}
            <div className="hero-character">
              {charImg('ch-leg-far', '')}
              {charImg('ch-leg-near', '')}
              {charImg('ch-thigh', '')}
              {charImg('ch-torso', '')}
              {charImg('ch-head', 'EXE Elite character')}
            </div>
            <h1 className="hero-title">
              <span className="name">{s.heroTitle}</span>
            </h1>
          </div>
          <div className="typing-container">
            <span className="typing-text">{typed}</span>
            <span className="typing-cursor">|</span>
          </div>
          <p className="hero-description">{s.heroDescription}</p>
          <div className="hero-buttons">
            <a href="#contact" className="btn btn-primary">Buy Panel</a>
            <a href="#products" className="btn btn-secondary">View Products</a>
          </div>
        </div>

        <div className="hero-slider" ref={sliderRef}>
          <div className="slider-wrapper" ref={wrapperRef}>
            {SLIDE_IMGS.map((src, i) => (
              <div className="slide" key={src}><img src={src} alt={`Slide ${i + 1}`} /></div>
            ))}
            <div className="slide"><img src={SLIDE_IMGS[0]} alt="Slide 1" /></div>
          </div>
        </div>
      </div>
      <div className="scroll-indicator">
        <div className="mouse">
          <div className="wheel"></div>
        </div>
        <span>Scroll Down</span>
      </div>
    </section>
  );
}
