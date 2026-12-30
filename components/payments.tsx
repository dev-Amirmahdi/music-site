'use client';
import { InlineAlert } from '@/components/ui/inline-alert';
import resultStyles from './payment-result.module.scss';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { useApp } from './providers';
import { money, persianDigits } from '@/lib/api';
import { createMusicOrder, getOrder, OrdersApiError, type Order } from '@/lib/orders';
import { getCheckoutMusic } from '@/lib/checkout-music';
import { CheckoutTracks } from './checkout-tracks';
import type { Remix } from '@/lib/types';
import { getWalletBalance, payWithWallet, WalletApiError, type WalletPayment } from '@/lib/wallet';
import {
  requestPayment,
  verifyPayment,
  PaymentsApiError,
  type VerifiedPayment,
} from '@/lib/payments';
export function PaymentCheckout() {
  const { user, ready } = useApp();
  const params = useSearchParams();
  if (!ready)
    return (
      <main className="site-container site-section" role="status">
        در حال آماده‌سازی حساب…
      </main>
    );
  if (!user)
    return (
      <main className="site-container site-section payment-v1">
        <h1>تکمیل خرید موسیقی</h1>
        <p>برای ثبت سفارش وارد حساب شوید.</p>
        <Link
          className="theme-button theme-button--primary"
          href={'/account/login?returnUrl=' + encodeURIComponent('/checkout?' + params.toString())}
        >
          ورود به حساب
        </Link>
      </main>
    );
  return (
    <Checkout
      key={user.token + ':' + params.toString()}
      token={user.token}
      musicIds={params.get('musicIds') || ''}
      initialOrderId={params.get('orderId') || ''}
    />
  );
}
function Checkout({
  token,
  musicIds,
  initialOrderId,
}: {
  token: string;
  musicIds: string;
  initialOrderId: string;
}) {
  const { notify, reloadProfile, refreshTracks, removeBasketItem, clearPaidOrder } = useApp();
  const [method, setMethod] = useState<'zarinpal' | 'wallet'>('zarinpal');
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [walletError, setWalletError] = useState('');
  const [walletRevision, setWalletRevision] = useState(0);
  const [receipt, setReceipt] = useState<WalletPayment | null>(null);
  const receiptHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (receipt) receiptHeading.current?.focus();
  }, [receipt]);
  useEffect(() => {
    const c = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Clear the previous account's balance before its replacement request.
    setWalletBalance(null);
    setWalletError('');
    getWalletBalance(token, c.signal)
      .then((v) => {
        if (!c.signal.aborted) setWalletBalance(v.balanceRial);
      })
      .catch((e) => {
        if (!c.signal.aborted)
          setWalletError(e instanceof Error ? e.message : 'موجودی دریافت نشد.');
      });
    return () => c.abort();
  }, [token, walletRevision]);
  const [ids, setIds] = useState(() => [
    ...new Set(musicIds.split(',').filter(Boolean).map(Number)),
  ]);
  const [selectedTracks, setSelectedTracks] = useState<Remix[]>([]);
  const [tracksLoading, setTracksLoading] = useState(false);
  const [tracksError, setTracksError] = useState('');
  const [tracksRevision, setTracksRevision] = useState(0);
  const tracksCache = useRef(new Map<number, Remix>());
  const valid = ids.length > 0 && ids.every((n) => Number.isSafeInteger(n) && n > 0);
  const [orderId, setOrderId] = useState(initialOrderId ? Number(initialOrderId) : null),
    [quotedAmount, setQuotedAmount] = useState<number | null>(null),
    [order, setOrder] = useState<Order | null>(null),
    [error, setError] = useState<Error | null>(null),
    [busy, setBusy] = useState(false),
    [attempt, setAttempt] = useState(0),
    [uncertain, setUncertain] = useState(false);
  const lock = useRef(false),
    alive = useRef(true);
  const selectionKey = ids.join(',');
  useEffect(() => {
    if (orderId || !valid) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Reconcile the displayed selection with the current order/cache request lifecycle.
      setSelectedTracks([]);
      setTracksLoading(false);
      return;
    }
    const c = new AbortController();
    const selectionIds = selectionKey.split(',').map(Number);
    if (selectionIds.every((id) => tracksCache.current.has(id))) {
      setSelectedTracks(selectionIds.map((id) => tracksCache.current.get(id)!));
      setTracksLoading(false);
      return;
    }
    setTracksLoading(true);
    setTracksError('');
    getCheckoutMusic(selectionIds, token, c.signal)
      .then((tracks) => {
        if (!c.signal.aborted) {
          tracks.forEach((track) => tracksCache.current.set(track.id, track));
          setSelectedTracks(tracks);
        }
      })
      .catch((e) => {
        if (!c.signal.aborted)
          setTracksError(e instanceof Error ? e.message : 'اطلاعات موسیقی دریافت نشد.');
      })
      .finally(() => {
        if (!c.signal.aborted) setTracksLoading(false);
      });
    return () => c.abort();
  }, [selectionKey, token, orderId, valid, tracksRevision]);
  function removeSelection(id: number) {
    if (busy || uncertain || orderId) return;
    if (!removeBasketItem(id)) return;
    const remaining = ids.filter((value) => value !== id);
    setIds(remaining);
    setSelectedTracks((tracks) => tracks.filter((track) => track.id !== id));
    window.history.replaceState(
      null,
      '',
      remaining.length ? '/checkout?musicIds=' + remaining.join(',') : '/checkout',
    );
    notify('ریمیکس از انتخاب‌ها حذف شد.', { variant: 'success' });
  }
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (orderId == null) return;
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Do not display a previous order while a different order or account is loading.
    setOrder(null);
    setError(null);
    getOrder(token, orderId, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setOrder(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e);
      });
    return () => controller.abort();
  }, [token, orderId, attempt]);
  async function create() {
    if (lock.current || !valid) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const created = await createMusicOrder(token, ids);
      if (!alive.current) return;
      setQuotedAmount(created.totalAmountRial);
      window.history.replaceState(null, '', '/checkout?orderId=' + created.orderId);
      setOrderId(created.orderId);
    } catch (e) {
      if (alive.current) {
        setError(e as Error);
        if (e instanceof PaymentsApiError || e instanceof OrdersApiError)
          setUncertain(e.status === 0 || e.status >= 500);
        else setUncertain(true);
      }
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function pay() {
    if (lock.current || !order) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      if (method === 'wallet') {
        if (walletBalance === null || walletBalance < order.totalAmountRial)
          throw new Error('موجودی کیف پول کافی نیست.');
        const value = await payWithWallet(token, order.id);
        if (!alive.current) return;
        setReceipt(value);
        void clearPaidOrder(value.orderId).catch(() => {
          notify('پرداخت موفق بود؛ به‌روزرسانی سبد انجام نشد.', { variant: 'warning' });
        });
        setWalletBalance(value.balanceAfterRial);
        notify('پرداخت سفارش از کیف پول تأیید شد.', { variant: 'success' });
        refreshTracks();
        void reloadProfile().catch(() => {});
        return;
      }
      const payment = await requestPayment(token, order.id);
      if (!alive.current) return;
      if (payment.amountRial !== order.totalAmountRial) {
        setAttempt((n) => n + 1);
        throw new PaymentsApiError(
          409,
          'مبلغ پرداخت تغییر کرده است؛ مبلغ سفارش را دوباره بررسی کنید.',
        );
      }
      window.location.assign(payment.paymentUrl);
    } catch (e) {
      if (alive.current) {
        setError(e as Error);
        if (method === 'wallet') setWalletRevision((n) => n + 1);
      }
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  if (receipt)
    return (
      <main className="checkout-page payment-checkout checkout-clean">
        <section className="glass-panel wallet-v1__receipt">
          <i className="fas fa-circle-check" aria-hidden="true" />
          <h1 ref={receiptHeading} tabIndex={-1}>
            پرداخت با کیف پول تأیید شد
          </h1>
          <dl>
            <div>
              <dt>شماره سفارش</dt>
              <dd>{money(receipt.orderId)}</dd>
            </div>
            <div>
              <dt>شناسه گردش برداشت</dt>
              <dd>{money(receipt.walletTransactionId)}</dd>
            </div>
            <div>
              <dt>مبلغ پرداخت</dt>
              <dd>{money(receipt.amountRial)} ریال</dd>
            </div>
            <div>
              <dt>موجودی باقی‌مانده</dt>
              <dd>{money(receipt.balanceAfterRial)} ریال</dd>
            </div>
          </dl>
          <Link className="theme-button theme-button--primary" href="/profile/wallet">
            مشاهده کیف پول و گردش‌ها
          </Link>
          <Link className="theme-button theme-button--ghost" href="/profile/orders">
            سفارش‌های من
          </Link>
        </section>
      </main>
    );
  return (
    <main className="checkout-page payment-checkout checkout-clean">
      <header className="checkout-page__header page-heading">
        <div className="page-heading__copy">
          <p className="page-heading__eyebrow">آخرین قدم</p>
          <h1 className="page-heading__title">تکمیل پرداخت</h1>
        </div>
        <Link href="/special-remixes" className="checkout-page__back-link">
          <i className="fas fa-arrow-right" aria-hidden="true" /> بازگشت به ریمیکس‌ها
        </Link>
      </header>
      <div className="checkout-page__layout">
        <section className="glass-panel checkout-page__flow" aria-label="مراحل تکمیل پرداخت">
          {error && (
            <InlineAlert>
              <p>{persianDigits(error.message)}</p>
              {(error instanceof PaymentsApiError ||
                error instanceof OrdersApiError ||
                error instanceof WalletApiError) &&
                error.status === 401 && (
                  <Link
                    href={
                      '/account/login?returnUrl=' +
                      encodeURIComponent(
                        orderId ? '/checkout?orderId=' + orderId : '/checkout?musicIds=' + musicIds,
                      )
                    }
                  >
                    ورود دوباره
                  </Link>
                )}
            </InlineAlert>
          )}
          {!orderId ? (
            <>
              <header className="checkout-payment__header checkout-clean__intro">
                <h2>بررسی سفارش</h2>
              </header>
              {valid ? (
                <>
                  <p className="checkout-clean__selection">
                    {money(new Set(ids).size)} ریمیکس انتخاب کرده‌اید.
                  </p>
                  {tracksLoading ? (
                    <p role="status">در حال دریافت ریمیکس‌ها…</p>
                  ) : tracksError ? (
                    <InlineAlert>
                      {persianDigits(tracksError)}
                      <button
                        className="theme-button theme-button--ghost"
                        onClick={() => setTracksRevision((n) => n + 1)}
                      >
                        تلاش دوباره
                      </button>
                    </InlineAlert>
                  ) : (
                    <CheckoutTracks
                      tracks={selectedTracks}
                      busy={busy || uncertain}
                      onRemove={removeSelection}
                    />
                  )}
                  {uncertain && (
                    <p>
                      نتیجه ثبت مشخص نیست؛ سفارش‌های خود را بررسی کنید تا خرید تکراری ایجاد نشود.
                    </p>
                  )}
                </>
              ) : (
                <p>
                  ریمیکسی انتخاب نشده است. <Link href="/special-remixes">انتخاب ریمیکس</Link>
                </p>
              )}
            </>
          ) : !order ? (
            <>
              <p role="status">
                {error ? 'دریافت سفارش انجام نشد.' : 'در حال دریافت مبلغ و اقلام سفارش…'}
              </p>
              {error && (
                <button
                  className="theme-button theme-button--ghost"
                  onClick={() => setAttempt((n) => n + 1)}
                >
                  تلاش دوباره
                </button>
              )}
            </>
          ) : (
            <>
              <header className="checkout-payment__header">
                <span className="checkout-clean__secure">
                  <i className="fas fa-lock" aria-hidden="true" /> پرداخت امن
                </span>
                <h2>چطور پرداخت می‌کنید؟</h2>
              </header>
              <PaymentMethods
                busy={busy}
                method={method}
                onChange={setMethod}
                balance={walletBalance}
                amount={order.totalAmountRial}
              />
              {walletError && (
                <InlineAlert>
                  <p>{persianDigits(walletError)}</p>
                  <button
                    className="theme-button theme-button--ghost"
                    disabled={busy}
                    onClick={() => setWalletRevision((n) => n + 1)}
                  >
                    دریافت دوباره موجودی
                  </button>
                </InlineAlert>
              )}
              {walletBalance !== null && walletBalance < order.totalAmountRial && (
                <p className="wallet-v1__hint">
                  کسری موجودی: {money(order.totalAmountRial - walletBalance)} ریال.{' '}
                  <Link href="/profile/wallet">شارژ کیف پول</Link>
                </p>
              )}
              {order.paidAtUtc && (
                <p>برای این سفارش زمان پرداخت ثبت شده است. جزئیات را در سفارش‌های من ببینید.</p>
              )}
            </>
          )}
        </section>
        <aside className="checkout-page__summary" aria-label="خلاصه سفارش">
          <section className="order-total glass-panel">
            <div className="order-total__heading">
              <div>
                <h2>خلاصه پرداخت</h2>
              </div>
            </div>
            <p className="checkout-clean__summary-guide">
              برای تکمیل خرید، مبلغ سفارش را بررسی و پرداخت را ثبت کنید.
            </p>
            <div className="order-total__total order-total__total--review">
              <span>مبلغ قابل پرداخت</span>
              <strong>
                {(order?.totalAmountRial ?? quotedAmount) !== null ? (
                  <>
                    <bdi className="price-value" dir="ltr">
                      {money((order?.totalAmountRial ?? quotedAmount ?? 0) / 10)}{' '}
                      <small>تومان</small>
                    </bdi>
                  </>
                ) : (
                  <span className="checkout-clean__pending-amount">پس از بررسی سفارش</span>
                )}
              </strong>
            </div>
            {!orderId && valid && (
              <button
                className="theme-button theme-button--primary checkout-payment__submit"
                disabled={busy || uncertain}
                onClick={() => void create()}
              >
                {busy ? 'در حال دریافت مبلغ…' : 'بررسی مبلغ و ادامه'}
                <i className="fas fa-arrow-left" aria-hidden="true" />
              </button>
            )}
            {order && !order.paidAtUtc && (
              <button
                className="theme-button theme-button--primary checkout-payment__submit"
                disabled={
                  busy ||
                  (method === 'wallet' &&
                    (walletBalance === null || walletBalance < order.totalAmountRial))
                }
                onClick={() => void pay()}
              >
                {busy
                  ? 'در حال انجام پرداخت…'
                  : method === 'wallet'
                    ? 'پرداخت نهایی از کیف پول'
                    : 'پرداخت نهایی'}{' '}
                <i className="fas fa-arrow-left" aria-hidden="true" />
              </button>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
function PaymentMethods({
  busy,
  method,
  onChange,
  balance,
  amount,
}: {
  busy: boolean;
  method: 'zarinpal' | 'wallet';
  onChange: (v: 'zarinpal' | 'wallet') => void;
  balance: number | null;
  amount: number;
}) {
  return (
    <div className="checkout-payment__options" role="radiogroup" aria-label="انتخاب روش پرداخت">
      {(
        [
          ['zarinpal', 'زرین‌پال', 'zarrinpal.png'],
          ['wallet', 'پرداخت از کیف پول', null],
        ] as const
      ).map(([id, title, logo]) => {
        const supported =
          id === 'zarinpal' || (id === 'wallet' && balance !== null && balance >= amount);
        const selected = id === method;
        return (
          <label
            key={id}
            className={
              'checkout-payment__option ' +
              (selected
                ? 'checkout-payment__option--selected'
                : !supported
                  ? 'checkout-payment__option--disabled'
                  : '')
            }
          >
            <input
              type="radio"
              className="checkout-payment__radio"
              name="payment-gateway"
              checked={selected}
              disabled={!supported || busy}
              onChange={() => {
                if (id === 'wallet' || id === 'zarinpal') onChange(id);
              }}
              aria-label={title}
            />
            <span className="checkout-payment__logo">
              {logo ? (
                <Image
                  src={'/assets/img-portal/' + logo}
                  alt={'درگاه ' + title}
                  width={80}
                  height={48}
                  sizes="80px"
                />
              ) : (
                <i className="fas fa-wallet checkout-payment__wallet-logo" aria-hidden="true" />
              )}
            </span>
            <span className="checkout-payment__name">
              <strong>{title}</strong>
              <small>
                {id === 'wallet'
                  ? balance === null
                    ? 'موجودی دریافت نشده است'
                    : 'موجودی: ' + money(balance / 10) + ' تومان'
                  : supported
                    ? 'پرداخت امن آنلاین'
                    : 'در حال حاضر در دسترس نیست'}
              </small>
              {id === 'wallet' && selected && balance !== null && balance >= amount && (
                <small>مانده پس از پرداخت: {money((balance - amount) / 10)} تومان</small>
              )}
            </span>
            <span className="checkout-payment__indicator" aria-hidden="true">
              <i className="fas fa-check" />
            </span>
          </label>
        );
      })}
    </div>
  );
}
export function PaymentResult() {
  const params = useSearchParams();
  const authority = params.get('authority') || params.get('Authority') || '';
  const status = params.get('status') || params.get('Status') || '';
  const { refreshTracks, reloadProfile, user, basketReady, clearPaidOrder, notify } = useApp();
  const [result, setResult] = useState<VerifiedPayment | null>(null),
    [error, setError] = useState<Error | null>(null),
    [attempt, setAttempt] = useState(0);
  const refresh = useRef({ refreshTracks, reloadProfile });
  useLayoutEffect(() => {
    refresh.current = { refreshTracks, reloadProfile };
  }, [refreshTracks, reloadProfile]);
  useEffect(() => {
    if (!result || !user || !basketReady) return;
    let active = true;
    void clearPaidOrder(result.orderId).catch(() => {
      if (active) notify('پرداخت موفق بود؛ به‌روزرسانی سبد انجام نشد.', { variant: 'warning' });
    });
    return () => {
      active = false;
    };
  }, [result, user, basketReady, clearPaidOrder, notify]);
  useEffect(() => {
    if (!result || !user) return;
    const key =
      'wallet-deposit-v1:' + encodeURIComponent(String(user.id || user.userId || user.userName));
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (saved?.orderId === result.orderId) sessionStorage.removeItem(key);
    } catch {}
  }, [result, user]);
  useEffect(() => {
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Changed gateway callback parameters or a retry must clear the previous verification result.
    setResult(null);
    setError(null);
    verifyPayment(authority, status)
      .then((value) => {
        if (!active) return;
        setResult(value);
        refresh.current.refreshTracks();
        void refresh.current.reloadProfile().catch(() => {});
      })
      .catch((e) => {
        if (active) setError(e);
      });
    return () => {
      active = false;
    };
  }, [authority, status, attempt]);
  return (
    <main className={resultStyles.page}>
      <section
        className={`${resultStyles.card} ${result ? resultStyles.success : error ? resultStyles.failure : resultStyles.pending}`}
        aria-labelledby="payment-result-title"
        aria-busy={!result && !error}
      >
        <div className={resultStyles.topline}>
          <span>DJ PUNI</span>
          <span>رسید پرداخت</span>
        </div>
        <div className={resultStyles.icon} aria-hidden="true">
          <i
            className={`fas ${result ? 'fa-check' : error ? 'fa-exclamation' : 'fa-spinner fa-spin'}`}
          />
        </div>
        <div aria-live="polite" aria-atomic="true">
          <h1 id="payment-result-title">
            {result
              ? 'پرداخت با موفقیت تأیید شد'
              : error
                ? 'پرداخت تأیید نشد'
                : 'در حال بررسی پرداخت'}
          </h1>
          {result ? (
            <>
              <p className={resultStyles.message}>
                {persianDigits(result.message || 'پرداخت توسط سرور تأیید شد.')}
              </p>
              <dl className={resultStyles.receipt}>
                <dt>شماره سفارش</dt>
                <dd>{money(result.orderId)}</dd>
                <dt>شناسه پرداخت</dt>
                <dd>{money(result.paymentId)}</dd>
                <dt>شماره پیگیری</dt>
                <dd>
                  <bdi>{persianDigits(result.refId || 'از سرور دریافت نشد')}</bdi>
                </dd>
              </dl>
            </>
          ) : error ? (
            <div>
              <p className={resultStyles.message}>{persianDigits(error.message)}</p>
              {authority && status && (
                <button
                  className="theme-button theme-button--ghost"
                  onClick={() => setAttempt((x) => x + 1)}
                >
                  بررسی دوباره از سرور
                </button>
              )}
            </div>
          ) : (
            <p className={resultStyles.message}>
              لطفاً چند لحظه صبر کنید؛ نتیجه پرداخت از سرور دریافت می‌شود.
            </p>
          )}
        </div>
        <div className={resultStyles.actions}>
          <Link className="theme-button theme-button--primary" href="/profile/orders">
            مشاهده سفارش‌ها <i className="fas fa-arrow-left" aria-hidden="true" />
          </Link>
          <Link className="theme-button theme-button--ghost" href="/special-remixes">
            بازگشت به موسیقی
          </Link>
        </div>
        <Link className={resultStyles.wallet} href="/profile/wallet">
          کیف پول و گردش‌ها
        </Link>
      </section>
    </main>
  );
}
export function BuyMusic({
  remix,
  compact = false,
  label,
}: {
  remix: Remix;
  compact?: boolean;
  label?: string;
}) {
  const { addToBasket, basketReady } = useApp();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className={
        compact ? 'track-card__action track-card__purchase' : 'theme-icon-button remix-card__cart'
      }
      onClick={async () => {
        if (pending || !basketReady) return;
        setPending(true);
        try {
          await addToBasket(remix);
        } catch {
          // The shared basket action already reports the failure to the user.
        } finally {
          setPending(false);
        }
      }}
      disabled={pending || !basketReady}
      aria-busy={pending || !basketReady}
      aria-label={'افزودن موسیقی ' + persianDigits(remix.title) + ' به انتخاب‌های خرید'}
      title="افزودن به انتخاب‌های خرید"
    >
      <i className={`fas ${pending ? 'fa-spinner fa-spin' : 'fa-cart-plus'}`} aria-hidden="true" />
      {label && <span>{label}</span>}
    </button>
  );
}
