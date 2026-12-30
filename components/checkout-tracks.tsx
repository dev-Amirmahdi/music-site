'use client';
import Image from 'next/image';
import { money, persianDigits } from '@/lib/api';
import type { Remix } from '@/lib/types';
export function CheckoutTracks({
  tracks,
  busy,
  onRemove,
}: {
  tracks: Remix[];
  busy: boolean;
  onRemove?: (id: number) => void;
}) {
  return (
    <ul className="checkout-tracks" aria-label="ریمیکس‌های انتخاب‌شده">
      {tracks.map((track) => (
        <li key={track.id} className="checkout-tracks__item">
          <Image
            src={track.coverUrl}
            alt={'کاور ' + persianDigits(track.title)}
            width={80}
            height={80}
            unoptimized={/^https?:\/\//i.test(track.coverUrl)}
            loading="lazy"
          />
          <div className="checkout-tracks__identity">
            <h3 className="font-body">{persianDigits(track.title)}</h3>
            {track.artist && <p>{persianDigits(track.artist)}</p>}
            {!track.artist && <small>شناسه {money(track.id)}</small>}
          </div>
          {onRemove && (
            <button
              type="button"
              className="checkout-tracks__remove"
              disabled={busy}
              aria-label={'حذف ' + persianDigits(track.title) + ' از انتخاب‌ها'}
              title="حذف از انتخاب‌ها"
              onClick={() => onRemove(track.id)}
            >
              <svg
                className="checkout-tracks__remove-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>حذف</span>
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
