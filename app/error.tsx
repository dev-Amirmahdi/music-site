'use client';

import { NotFoundGlitch } from '@/components/ui/be-ui-404-not-found';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <NotFoundGlitch
      code="خطا"
      eyebrow="پخش با اختلال روبه‌رو شد"
      title="این صفحه الان آماده نیست"
      description="یک بار دیگر تلاش کن یا به صفحهٔ اصلی برگرد."
      homeLabel="رفتن به صفحهٔ اصلی"
      retry={reset}
      retryLabel="تلاش دوباره"
    />
  );
}
