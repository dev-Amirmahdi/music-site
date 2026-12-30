'use client';

import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import '@/styles/border-beam.scss';

type BorderBeamProps = {
  lightWidth?: number;
  duration?: number;
  lightColor?: string;
  borderWidth?: number;
  className?: string;
};

export function BorderBeam({
  lightWidth = 240,
  duration = 4.5,
  lightColor = '#ff3047',
  borderWidth = 3,
  className,
}: BorderBeamProps) {
  const frameRef = useRef<HTMLSpanElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const updatePath = () => {
      const width = frame.offsetWidth;
      const height = frame.offsetHeight;
      if (!width || !height) return;
      const radius = Math.min(
        parseFloat(getComputedStyle(frame).borderTopLeftRadius) || 0,
        width / 2,
        height / 2,
      );
      frame.style.setProperty(
        '--border-beam-path',
        `path("M ${radius} 0 H ${width - radius} Q ${width} 0 ${width} ${radius} V ${height - radius} Q ${width} ${height} ${width - radius} ${height} H ${radius} Q 0 ${height} 0 ${height - radius} V ${radius} Q 0 0 ${radius} 0 Z")`,
      );
    };

    updatePath();
    const observer = new ResizeObserver(updatePath);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  return (
    <span
      ref={frameRef}
      className={['border-beam', className].filter(Boolean).join(' ')}
      aria-hidden="true"
      style={
        {
          '--border-beam-width': `${borderWidth}px`,
        } as React.CSSProperties
      }
    >
      <motion.span
        className="border-beam__light"
        style={
          {
            width: `${lightWidth}px`,
            height: `${lightWidth}px`,
            background: `radial-gradient(circle, #fff 0%, #fff1ec 5%, ${lightColor} 20%, ${lightColor}b3 38%, transparent 70%)`,
            offsetPath: 'var(--border-beam-path)',
            offsetAnchor: 'center',
          } as React.CSSProperties
        }
        animate={reduceMotion ? { offsetDistance: '0%' } : { offsetDistance: ['0%', '100%'] }}
        transition={{
          duration: reduceMotion ? 0 : duration,
          repeat: reduceMotion ? 0 : Infinity,
          ease: 'linear',
        }}
      />
    </span>
  );
}
