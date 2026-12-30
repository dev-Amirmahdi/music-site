'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'motion/react';
import { persianDigits } from '@/lib/api';
import { cn } from '@/lib/utils';
import styles from './be-ui-404-not-found.module.scss';

const DEFAULTS = {
  code: '۴۰۴',
  eyebrow: 'سیگنال این صفحه پیدا نشد',
  title: 'این صفحه توی پلی‌لیست نیست',
  description: 'لینکی که باز کردی وجود نداره یا جابه‌جا شده.',
  homeHref: '/',
  homeLabel: 'رفتن به صفحه اصلی',
  browseHref: '/remixes',
  browseLabel: 'گشتن بین ریمیکس‌ها',
};

export interface NotFoundProps {
  className?: string;
  code?: string;
  eyebrow?: string;
  title?: string;
  description?: string;
  homeHref?: string;
  homeLabel?: string;
  browseHref?: string;
  browseLabel?: string;
  retry?: () => void;
  retryLabel?: string;
}

interface StageProps {
  className?: string;
  children: ReactNode;
}

function Stage({ className, children }: StageProps) {
  return (
    <section className={cn(styles.stage, className)}>
      <div className={styles.content}>{children}</div>
    </section>
  );
}

function Scramble({ text }: { text: string }) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    if (reduceMotion) return;

    const glyphs = '۰۱۲۳۴۵۶۷۸۹؟!×';
    const characters = Array.from(text);
    const startedAt = performance.now();
    let frame = 0;
    let lastTick = 0;

    const animate = (now: number) => {
      if (now - lastTick >= 55) {
        lastTick = now;
        const settled = Math.floor(Math.min((now - startedAt) / 600, 1) * characters.length);
        setDisplay(
          characters
            .map((character, index) =>
              index < settled || character === ' '
                ? character
                : glyphs[Math.floor(Math.random() * glyphs.length)],
            )
            .join(''),
        );
      }

      if (now - startedAt < 600) frame = requestAnimationFrame(animate);
      else setDisplay(text);
    };

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [reduceMotion, text]);

  return <span className="tabular-nums">{persianDigits(reduceMotion ? text : display)}</span>;
}

export function NotFoundGlitch({
  className,
  code = DEFAULTS.code,
  eyebrow = DEFAULTS.eyebrow,
  title = DEFAULTS.title,
  description = DEFAULTS.description,
  homeHref = DEFAULTS.homeHref,
  homeLabel = DEFAULTS.homeLabel,
  browseHref = DEFAULTS.browseHref,
  browseLabel = DEFAULTS.browseLabel,
  retry,
  retryLabel = 'تلاش دوباره',
}: NotFoundProps) {
  return (
    <main>
      <Stage className={className}>
        <p className={styles.signal}>{eyebrow}</p>
        <div className={styles.code} aria-hidden="true">
          <span className={cn(styles.codeLayer, styles.codeLayerPrimary)}>
            <Scramble text={code} />
          </span>
          <span className={cn(styles.codeLayer, styles.codeLayerAccent)}>
            <Scramble text={code} />
          </span>
          <Scramble text={code} />
        </div>
        <div>
          <h1 className={styles.heading}>{title}</h1>
          <p className={styles.description}>{description}</p>
        </div>
        <div className={styles.actions}>
          {retry ? (
            <button type="button" className="theme-button theme-button--primary" onClick={retry}>
              {retryLabel}
            </button>
          ) : (
            <Link href={browseHref} className="theme-button theme-button--primary">
              {browseLabel}
            </Link>
          )}
          <Link href={homeHref} className="theme-button theme-button--ghost">
            {homeLabel}
          </Link>
        </div>
      </Stage>
    </main>
  );
}
