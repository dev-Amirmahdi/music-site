'use client';
import { money } from '@/lib/api';
import { platformStats, usePlatformStats } from '@/lib/platform-stats';
import '@/styles/platform-stats.scss';

export function PlatformStats() {
  const values = usePlatformStats();
  return (
    <section className="platform-stats site-container" aria-labelledby="home-platform-stats-title">
      <header className="platform-stats__heading">
        <span className="section-heading__title-icon" aria-hidden="true">
          <i className="fa-solid fa-chart-line" />
        </span>
        <h2 id="home-platform-stats-title">آمار پلتفرم</h2>
      </header>
      <dl className="platform-stats__grid">
        {platformStats.map(([key, label, icon], index) => (
          <div className="platform-stats__card" key={key}>
            <dt>
              <span className="platform-stats__icon" aria-hidden="true">
                <i className={`fa-solid fa-${icon}`} />
              </span>
              <span>{label}</span>
            </dt>
            <dd>
              <strong>{values[index] === null ? '—' : money(values[index]!)}</strong>
              {values[index] === null && <small>در انتظار داده رسمی</small>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
