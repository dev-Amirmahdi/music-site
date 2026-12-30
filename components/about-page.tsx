'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { money } from '@/lib/api';
import { platformStats as stats, usePlatformStats } from '@/lib/platform-stats';
import { validAbout, type AboutSettings } from '@/lib/about-settings-schema';
import { usePageImages } from '@/components/page-images-provider';
const collaboration = [
  ['اسپانسر ریمیکس', 'حمایت از تولید و انتشار یک ریمیکس در Dj Puni', 'bolt'],
  ['سفارش ریمیکس', 'بررسی درخواست تولید برای پروژه یا انتشار شما', 'sliders'],
  ['همکاری تبلیغاتی', 'همکاری محتوایی متناسب با فضای موسیقی و مخاطبان', 'bullhorn'],
  ['همکاری تجاری', 'گفت‌وگو درباره رویداد، برند و فرصت‌های مشترک', 'handshake'],
] as const;
export function AboutPage() {
  const { about: aboutImage } = usePageImages();
  const vals = usePlatformStats();
  const [about, setAbout] = useState<AboutSettings | null>(null);
  const [aboutError, setAboutError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/about-settings', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('About unavailable');
        const data: unknown = await response.json();
        if (!validAbout(data)) throw new Error('Invalid about settings');
        setAbout(data);
      })
      .catch(() => { if (!controller.signal.aborted) setAboutError(true); });
    return () => controller.abort();
  }, []);
  const [contact, setContact] = useState<{ email: string; phone: string; instagram: string; telegram: string; whatsapp: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/contact-settings', { cache: 'no-store', signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error('Contact unavailable'); return response.json(); })
      .then(setContact).catch(() => {});
    return () => controller.abort();
  }, []);
  const ref = useRef<HTMLElement | null>(null);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const section = ref.current;
    if (!section) return;
    let raf = 0;
    const onVisible = () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setProgress(1);
        return;
      }
      const start = performance.now();
      const tick = (time: number) => {
        const t = Math.min(1, (time - start) / 1100);
        setProgress(1 - Math.pow(1 - t, 3));
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          onVisible();
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(section);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div className="migrated-about-us">
      <main className="about-page">
        <section className="about-hero" aria-labelledby="about-hero-title">
          <Image
            className="about-hero__image"
            src={aboutImage}
            width={1867}
            height={842}
            sizes="100vw"
            alt="DJ Puni در حال اجرای موسیقی"
            decoding="async"
          />
          <div className="about-hero__overlay" aria-hidden="true" />
          <div className="about-hero__content site-container">
            <h1 id="about-hero-title">DJ Puni</h1>
            <p className="about-hero__role">دی‌جی و تهیه‌کننده موسیقی</p>
            <p className="about-hero__intro">
              ترکیبی از ریتم‌های عمیق، انرژی کلاب و ملودی‌های مدرن با امضای صوتی Dj Puni.
            </p>
            <div className="about-hero__actions">
              <Link className="theme-button theme-button--primary" href="/remixes">
                <i className="fa-solid fa-headphones" /> مشاهده ریمیکس‌ها
              </Link>
              <a className="theme-button about-button--glass" href="#collaboration">
                <i className="fa-solid fa-handshake" /> همکاری و اسپانسر ریمیکس
              </a>
            </div>
          </div>
        </section>
        <nav className="about-jump-nav" aria-label="دسترسی سریع صفحه درباره ما">
          <div className="about-jump-nav__inner site-container">
            <span>در این صفحه</span>
            <a href="#story">درباره DJ</a>
            <a href="#collaboration">همکاری</a>
            <a href="#contact">ارتباط</a>
          </div>
        </nav>
        <section id="story" className="about-story site-section site-section--background">
          <div className="about-story__layout site-container">
            <header className="about-section-heading">
              <h2>پشت موسیقی Dj Puni</h2>
            </header>
            <div className="about-story__body">
              {aboutError ? <p role="status">دریافت اطلاعات در حال حاضر امکان‌پذیر نیست.</p> : !about ? <p>در حال دریافت اطلاعات...</p> : <>
              {about.description.split(/\n\s*\n/).filter((paragraph) => paragraph.trim()).map((paragraph, index) => (
                <p key={index} style={{ whiteSpace: 'pre-line' }}>{paragraph}</p>
              ))}
              {(about.focus || about.identity) && <dl className="about-story__details">
                {about.focus && <div>
                  <dt>تمرکز</dt>
                  <dd>{about.focus}</dd>
                </div>}
                {about.identity && <div>
                  <dt>هویت برند</dt>
                  <dd>{about.identity}</dd>
                </div>}
              </dl>}
              {about.genres.length > 0 && <div className="about-genres">
                <span className="about-genres__label">سبک‌های منتخب</span>
                {about.genres.map((genre, index) => <span key={`${genre}-${index}`}>{genre}</span>)}
              </div>}
              </>}
            </div>
          </div>
        </section>
        <section
          ref={ref}
          className="about-stats site-section site-section--surface"
          aria-label="آمار پلتفرم"
        >
          <div className="site-container">
            <header className="about-section-heading about-section-heading--center">
              <h2>آمار پلتفرم</h2>
            </header>
            <div className="about-stats__grid">
              {stats.map(([key, label, ic], i) => (
                <article className="about-stat" key={key}>
                  <i className={'fa-solid fa-' + ic} aria-hidden="true" />
                  <strong
                    aria-label={vals[i] === null ? undefined : label + ': ' + money(vals[i] || 0)}
                  >
                    {vals[i] === null ? '—' : money(Math.round(vals[i] * progress))}
                  </strong>
                  <span>{label}</span>
                  {vals[i] === null && <small>در انتظار داده رسمی</small>}
                </article>
              ))}
            </div>
          </div>
        </section>
        <section id="collaboration" className="about-collaboration site-section">
          <div className="about-collaboration__inner site-container">
            <div className="about-collaboration__intro">
              <h2>از یک ایده تا یک ریمیکس شنیدنی</h2>
              <p>
                برای شرایط اسپانسرینگ، سفارش تولید و همکاری‌های تجاری می‌توانید جزئیات پروژه را
                مستقیماً مطرح کنید.
              </p>
              <a className="theme-button theme-button--primary" href="#contact">
                اسپانسر یک ریمیکس شوید <i className="fa-solid fa-arrow-down" />
              </a>
            </div>
            <div className="about-collaboration__options">
              {collaboration.map(([title, desc, ic]) => (
                <article className="collaboration-option" key={title}>
                  <i className={'fa-solid fa-' + ic} aria-hidden="true" />
                  <div>
                    <h3>{title}</h3>
                    <p>{desc}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section id="contact" className="about-contact site-section site-section--background">
          <div className="site-container">
            <header className="about-section-heading about-section-heading--center">
              <h2>برای همکاری در تماس باشید</h2>
              <p>از راه‌های زیر با ما در ارتباط باشید.</p>
            </header>
            <div className="about-contact__grid">
              {contact && [
                { icon: 'instagram', name: 'اینستاگرام', href: contact.instagram, brand: true },
                { icon: 'telegram', name: 'تلگرام', href: contact.telegram, brand: true },
                { icon: 'whatsapp', name: 'واتس‌اپ', href: contact.whatsapp, brand: true },
                { icon: 'envelope', name: 'ایمیل', href: contact.email ? `mailto:${contact.email}` : '', brand: false },
                { icon: 'phone', name: 'تلفن', href: contact.phone ? `tel:${contact.phone.replace(/[ ()-]/g, '')}` : '', brand: false },
              ].filter((item) => item.href).map((item) => (
                <a key={item.name} className="contact-channel" href={item.href} {...(item.brand ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                  <i className={`fa-${item.brand ? 'brands' : 'solid'} fa-${item.icon}`} aria-hidden="true" />
                  <span>{item.name}</span>
                  {!item.brand && <small dir="ltr">{item.icon === 'phone' ? contact.phone : contact.email}</small>}
                </a>
              ))}
            </div>
            {contact && ![contact.email, contact.phone, contact.instagram, contact.telegram, contact.whatsapp].some(Boolean) &&
              <p className="about-contact__notice" role="status">راه‌های ارتباطی هنوز ثبت نشده‌اند.</p>}
          </div>
        </section>
      </main>
    </div>
  );
}
