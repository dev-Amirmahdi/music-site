'use client';

import { useEffect, useRef, useState } from 'react';
import { OtpInput, type OtpInputHandle, type OtpStatus } from '@/components/ui/otp-input';

export default function OtpDemo() {
  const input = useRef<OtpInputHandle>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [status, setStatus] = useState<OtpStatus>('idle');
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <div className="flex min-h-64 items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <OtpInput
          ref={input}
          length={6}
          status={status}
          autoFocus
          hint="Try 204815, or anything else."
          successMessage="Code accepted."
          errorMessage="That code is not right."
          onChange={() => setStatus('idle')}
          onComplete={(value) => {
            setStatus(value === '204815' ? 'success' : 'error');
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => {
              input.current?.clear();
              setStatus('idle');
            }, 1600);
          }}
        />
      </div>
    </div>
  );
}
