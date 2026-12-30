import styles from './playback-icon.module.scss';

export function PageLoading() {
  return (
    <div className="app-loading" role="status" aria-live="polite" aria-busy="true">
      <span className={styles.fallback} aria-hidden="true" />
      <span className="app-loading__message">در حال دریافت موسیقی...</span>
    </div>
  );
}
