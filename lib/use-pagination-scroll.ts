'use client';

import { useEffect, useRef } from 'react';

export function usePaginationScroll(page: number) {
  const listRef = useRef<HTMLElement>(null);
  const previousPage = useRef(page);

  useEffect(() => {
    if (previousPage.current === page) return;
    previousPage.current = page;
    const frame = requestAnimationFrame(() => {
      listRef.current?.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [page]);

  return listRef;
}
