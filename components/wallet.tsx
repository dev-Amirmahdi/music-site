'use client';
import '@/styles/profile-wallet.scss';
import { SiteSelect } from '@/components/ui/site-select';
import { InlineAlert } from '@/components/ui/inline-alert';
import { usePaginationScroll } from '@/lib/use-pagination-scroll';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useApp } from './providers';
import { money, persianDigits } from '@/lib/api';
import { createUuid } from '@/lib/uuid';
import { getPurchaseSummary, OrdersApiError, type PurchaseSummary } from '@/lib/orders';
import {
  getWalletBalance,
  getWalletTransactions,
  depositWallet,
  parseRial,
  WalletApiError,
  type WalletPage,
} from '@/lib/wallet';
function date(value: string) {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? 'تاریخ نامعتبر'
    : persianDigits(
        new Intl.DateTimeFormat('fa-IR', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Asia/Tehran',
        }).format(d),
      );
}
function formatRialInput(value: string) {
  const digits = value
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace(/\D/g, '');
  return digits ? money(Number(digits)) : '';
}
function Failure({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <InlineAlert>
      <p>{persianDigits(error.message)}</p>
      {(error instanceof WalletApiError || error instanceof OrdersApiError) &&
      error.status === 401 ? (
        <Link href="/account/login?returnUrl=%2Fprofile%2Fwallet">ورود دوباره</Link>
      ) : (
        <button className="theme-button theme-button--ghost" onClick={retry}>
          تلاش دوباره
        </button>
      )}
    </InlineAlert>
  );
}
export function Wallet() {
  const { user } = useApp();
  return user ? (
    <WalletContent
      key={String(user.id || user.userId || user.userName) + user.token}
      token={user.token}
      account={String(user.id || user.userId || user.userName)}
    />
  ) : null;
}
function WalletContent({ token, account }: { token: string; account: string }) {
  const { notify } = useApp();
  const [revision, setRevision] = useState(0),
    [balance, setBalance] = useState<number | null>(null),
    [balanceError, setBalanceError] = useState<Error | null>(null),
    [data, setData] = useState<WalletPage | null>(null),
    [error, setError] = useState<Error | null>(null),
    [page, setPage] = useState(1),
    [take, setTake] = useState(10),
    [amount, setAmount] = useState(''),
    [busy, setBusy] = useState(false),
    [depositError, setDepositError] = useState(''),
    [pending, setPending] = useState<{ amountRial: number; requestId: string } | null>(null),
    [confirm, setConfirm] = useState(false),
    [confirmAmount, setConfirmAmount] = useState(0),
    [ready, setReady] = useState(false);
  const listRef = usePaginationScroll(page);
  const [summary, setSummary] = useState<PurchaseSummary | null>(null);
  const [summaryError, setSummaryError] = useState<Error | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Clear previous account/revision statistics before fetching their replacement.
    setSummary(null);
    setSummaryError(null);
    getPurchaseSummary(token, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setSummary(value);
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setSummaryError(
            cause instanceof Error ? cause : new Error('دریافت آمار خرید انجام نشد.'),
          );
      });
    return () => controller.abort();
  }, [token, revision]);
  const lock = useRef(false),
    alive = useRef(true);
  const storageKey = 'wallet-deposit-v1:' + encodeURIComponent(account);
  useEffect(() => {
    alive.current = true;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
      if (
        saved &&
        Number.isSafeInteger(saved.amountRial) &&
        saved.amountRial > 0 &&
        typeof saved.requestId === 'string'
      ) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- Restore the browser-only idempotency request after hydration.
        setPending(saved);
        setAmount(String(saved.amountRial));
      }
    } catch {}
    setReady(true);
    return () => {
      alive.current = false;
    };
  }, [storageKey]);
  useEffect(() => {
    const c = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Do not show a previous account's balance during its replacement request.
    setBalance(null);
    setBalanceError(null);
    getWalletBalance(token, c.signal)
      .then((v) => {
        if (!c.signal.aborted) setBalance(v.balanceRial);
      })
      .catch((e) => {
        if (!c.signal.aborted) setBalanceError(e);
      });
    return () => c.abort();
  }, [token, revision]);
  useEffect(() => {
    const c = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Clear the previous account/page ledger before fetching the next one.
    setData(null);
    setError(null);
    getWalletTransactions(token, page, take, undefined, c.signal)
      .then((v) => {
        if (!c.signal.aborted) setData(v);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e);
      });
    return () => c.abort();
  }, [token, page, take, revision]);
  async function deposit() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setDepositError('');
    try {
      const value = pending || { amountRial: parseRial(amount), requestId: createUuid() };
      sessionStorage.setItem(storageKey, JSON.stringify(value));
      setPending(value);
      const result = await depositWallet(token, value.amountRial, value.requestId);
      if (alive.current) {
        sessionStorage.setItem(storageKey, JSON.stringify({ ...value, orderId: result.orderId }));
        window.location.assign(result.paymentUrl);
      }
    } catch (e) {
      if (alive.current) {
        const message = e instanceof Error ? e.message : 'درخواست شارژ انجام نشد.';
        setDepositError(message);
        notify(message, { variant: 'error' });
      }
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  return (
    <section className="wallet-v1" aria-label="کیف پول">
      <header className="wallet-v1__heading">
        <div>
          <h2>
            <span className="profile-info__header-icon" aria-hidden="true">
              <i className="fa-solid fa-wallet" />
            </span>
            <span className="profile-form__title">کیف پول</span>
          </h2>
        </div>
        <button
          className="theme-button theme-button--ghost"
          onClick={() => setRevision((n) => n + 1)}
          disabled={busy}
        >
          <i className="fa-solid fa-arrows-rotate" aria-hidden="true" />
          به‌روزرسانی
        </button>
      </header>
      <div className="wallet-v1__overview">
        <section className="wallet-v1__balance glass-panel">
          <span className="wallet-v1__symbol" aria-hidden="true">
            <i className="fas fa-wallet" />
          </span>
          <h3>
            <i className="fa-regular fa-circle-question" aria-hidden="true" /> موجودی قابل استفاده
          </h3>
          {balanceError ? (
            <Failure error={balanceError} retry={() => setRevision((n) => n + 1)} />
          ) : (
            <>
              <strong aria-live="polite">
                {balance === null ? 'در حال دریافت…' : money(balance)}
              </strong>
            </>
          )}
          <div className="wallet-v1__metrics" aria-busy={!summary && !summaryError}>
            {(
              [
                [
                  'totalPaidRial',
                  'مجموع پرداخت‌ها',
                  'coins',
                  'مجموع مبلغ سفارش‌های خرید پرداخت‌شده، به ریال',
                ],
                [
                  'purchaseCount',
                  'مجموع خریدها',
                  'cart-shopping',
                  'تعداد سفارش‌های خرید پرداخت‌شده',
                ],
              ] as const
            ).map(([key, label, icon, description]) => (
              <div key={key} title={description}>
                <span className="wallet-v1__metric-icon" aria-hidden="true">
                  <i className={`fa-solid fa-${icon}`} />
                </span>
                <span>
                  {label}
                  <strong>{summary ? money(summary[key]) : summaryError ? '—' : '…'}</strong>
                </span>
              </div>
            ))}
          </div>
          {summaryError && <Failure error={summaryError} retry={() => setRevision((n) => n + 1)} />}
        </section>
        <form
          className="wallet-v1__deposit glass-panel"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) {
              try {
                setConfirmAmount(pending?.amountRial ?? parseRial(amount));
                setDepositError('');
                setConfirm(true);
              } catch (error) {
                setDepositError(error instanceof Error ? error.message : 'مبلغ معتبر نیست.');
              }
            }
          }}
        >
          <header className="wallet-v1__deposit-heading">
            <div>
              <h3>افزایش موجودی</h3>
              <p>مبلغ مورد نظر را برای افزایش موجودی وارد کنید.</p>
            </div>
            <span aria-hidden="true">
              <i className="fa-solid fa-plus" />
            </span>
          </header>
          <label htmlFor="wallet-amount">مبلغ شارژ (ریال)</label>
          <div className="wallet-v1__amount-field">
            <i className="fa-solid fa-wallet" aria-hidden="true" />
            <input
              id="wallet-amount"
              inputMode="numeric"
              className="form-control"
              value={amount}
              required
              placeholder="مبلغ (ریال)"
              disabled={busy || !!pending || !ready}
              onChange={(e) => {
                setAmount(formatRialInput(e.target.value));
                setConfirm(false);
              }}
            />
          </div>
          {depositError && <InlineAlert>{persianDigits(depositError)}</InlineAlert>}
          {pending && (
            <div className="wallet-v1__notice">
              <p>
                درخواست شارژ {money(pending.amountRial)} ریالی محفوظ است؛ ادامه، همان شناسه درخواست
                را استفاده می‌کند.
              </p>
              <button
                type="button"
                disabled={busy}
                className="theme-button theme-button--ghost"
                onClick={() => {
                  sessionStorage.removeItem(storageKey);
                  setPending(null);
                  setConfirm(false);
                  setDepositError('');
                }}
              >
                شروع درخواست جدید
              </button>
              <small>
                این گزینه درخواست قبلی را در سرور لغو نمی‌کند؛ قبل از شارژ جدید، گردش‌ها را بررسی
                کنید.
              </small>
            </div>
          )}
          {confirm ? (
            <div className="wallet-v1__notice" role="group" aria-label="تأیید مبلغ شارژ">
              <p>شارژ {money(confirmAmount)} ریال از درگاه انجام شود؟</p>
              <button
                type="button"
                className="theme-button theme-button--ghost"
                disabled={busy}
                onClick={() => setConfirm(false)}
              >
                انصراف
              </button>
              <button
                type="button"
                className="theme-button theme-button--primary"
                disabled={busy}
                onClick={() => void deposit()}
              >
                {busy ? 'در حال اتصال…' : 'ادامه به زرین‌پال'}
              </button>
            </div>
          ) : (
            <button className="theme-button theme-button--primary" disabled={busy || !ready}>
              {pending ? 'ادامه درخواست شارژ' : 'بررسی و شارژ کیف پول'}{' '}
              <i className="fa-solid fa-arrow-left" aria-hidden="true" />
            </button>
          )}
        </form>
      </div>
      <section ref={listRef} className="wallet-v1__history pagination-list-start">
        <header>
          <h3>
            <span className="wallet-v1__history-icon" aria-hidden="true">
              <i className="fa-solid fa-receipt" />
            </span>{' '}
            گردش‌های کیف پول
          </h3>
        </header>
        <div className="wallet-v1__filters">
          <label>
            تعداد در صفحه{' '}
            <SiteSelect
              aria-label="تعداد گردش در صفحه"
              value={take}
              onValueChange={(value) => {
                setTake(Number(value));
                setPage(1);
              }}
              options={[5, 10, 20].map((n) => ({ value: n, label: money(n) }))}
            />
          </label>
        </div>
        {error ? (
          <Failure error={error} retry={() => setRevision((n) => n + 1)} />
        ) : !data ? (
          <p role="status">در حال دریافت گردش‌ها…</p>
        ) : !data.items?.length ? (
          <div className="wallet-v1__empty">
            <i className="fas fa-receipt" aria-hidden="true" />
            <h4>گردشی برای این صفحه و فیلتر ثبت نشده است</h4>
            <p>پس از شارژ یا پرداخت، گردش تأییدشده اینجا نمایش داده می‌شود.</p>
            {page > 1 && (
              <button className="theme-button theme-button--ghost" onClick={() => setPage(1)}>
                صفحه اول
              </button>
            )}
          </div>
        ) : (
          <div
            className="wallet-v1__table"
            tabIndex={0}
            role="region"
            aria-label="جدول گردش‌های کیف پول؛ برای دیدن همه ستون‌ها پیمایش کنید"
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">تاریخ و زمان</th>
                  <th scope="col">مبلغ</th>
                  <th scope="col">موجودی پس از گردش</th>
                  <th scope="col">شرح</th>
                  <th scope="col">وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">
                      <time dateTime={item.dateCreated}>{date(item.dateCreated)}</time>
                    </th>
                    <td
                      className={`wallet-v1__transaction-amount${item.amountRial > 0 ? ' is-positive' : item.amountRial < 0 ? ' is-negative' : ''}`}
                    >
                      <bdi className="price-value" dir="ltr">
                        {money(item.amountRial)}
                      </bdi>
                    </td>
                    <td className="wallet-v1__transaction-balance">
                      {money(item.balanceAfterRial)}
                    </td>
                    <td>
                      {item.orderId ? (
                        <Link href={'/checkout?orderId=' + item.orderId}>
                          سفارش {money(item.orderId)}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span className="wallet-v1__recorded">
                        <i aria-hidden="true" />
                        ثبت‌شده
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.paging.totalPage > 1 && (
          <nav className="wallet-v1__pagination" aria-label="صفحات گردش کیف پول">
            <button
              className="theme-button theme-button--ghost"
              disabled={page <= 1}
              onClick={() => setPage((n) => n - 1)}
            >
              قبلی
            </button>
            <span>
              صفحه {money(page)} از {money(data.paging.totalPage)}
            </span>
            <button
              className="theme-button theme-button--ghost"
              disabled={page >= data.paging.totalPage}
              onClick={() => setPage((n) => n + 1)}
            >
              بعدی
            </button>
          </nav>
        )}
      </section>
    </section>
  );
}
