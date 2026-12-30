'use client';
import '@/styles/profile-orders.scss';
import { SiteSelect } from '@/components/ui/site-select';
import { InlineAlert } from '@/components/ui/inline-alert';
import { usePaginationScroll } from '@/lib/use-pagination-scroll';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useApp } from './providers';
import { money, persianDigits } from '@/lib/api';
import { getOrders, getOrder, OrdersApiError, type Order, type OrderPage } from '@/lib/orders';
function date(value: string | null) {
  if (!value) return 'ثبت نشده';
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
function orderStatus(status: number | string) {
  const key = String(status).toLowerCase();
  const labels: Record<string, string> = {
    '1': 'در انتظار پرداخت',
    pendingpayment: 'در انتظار پرداخت',
    '2': 'پرداخت‌شده',
    paid: 'پرداخت‌شده',
    '3': 'لغوشده',
    cancelled: 'لغوشده',
    '4': 'بازپرداخت‌شده',
    refunded: 'بازپرداخت‌شده',
  };
  return labels[key] || 'وضعیت نامشخص';
}
function orderStatusIcon(status: number | string) {
  const icons: Record<string, string> = {
    '1': 'clock',
    pendingpayment: 'clock',
    '2': 'circle-check',
    paid: 'circle-check',
    '3': 'ban',
    cancelled: 'ban',
    '4': 'rotate-left',
    refunded: 'rotate-left',
  };
  return icons[String(status).toLowerCase()] || 'circle-question';
}
function orderType(type: number | string) {
  const key = String(type).toLowerCase();
  const labels: Record<string, string> = {
    '1': 'خرید موسیقی',
    purchase: 'خرید موسیقی',
    '2': 'شارژ کیف پول',
    walletdeposit: 'شارژ کیف پول',
  };
  return labels[key] || 'سفارش';
}
function canContinuePayment(order: Order) {
  const status = String(order.status).toLowerCase();
  return !order.paidAtUtc && (status === '1' || status === 'pendingpayment');
}
function Failure({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <InlineAlert>
      <p>{persianDigits(error.message)}</p>
      {error instanceof OrdersApiError && error.status === 401 ? (
        <Link
          className="theme-button theme-button--primary"
          href="/account/login?returnUrl=%2Fprofile%2Forders"
        >
          ورود دوباره
        </Link>
      ) : (
        <button className="theme-button theme-button--ghost" onClick={retry}>
          تلاش دوباره
        </button>
      )}
    </InlineAlert>
  );
}
function Details({ id, token }: { id: number; token: string }) {
  const [order, setOrder] = useState<Order | null>(null),
    [error, setError] = useState<Error | null>(null),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Clear the previous order before fetching a different order/account or retrying.
    setOrder(null);
    setError(null);
    getOrder(token, id, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setOrder(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e);
      });
    return () => controller.abort();
  }, [token, id, attempt]);
  return (
    <div id={`order-details-${id}`} className="orders-v1__details">
      {error ? (
        <Failure error={error} retry={() => setAttempt((x) => x + 1)} />
      ) : !order ? (
        <p role="status">در حال دریافت جزئیات سفارش…</p>
      ) : (
        <>
          {order.details?.length ? (
            <ul className="orders-v1__products" aria-label="محصولات سفارش">
              {order.details.map((item) => (
                <li key={item.id}>
                  <span className="orders-v1__product-icon" aria-hidden="true">
                    <i
                      className={`fas ${orderType(order.type) === 'خرید موسیقی' ? 'fa-music' : 'fa-receipt'}`}
                    />
                  </span>
                  <div className="orders-v1__product-copy">
                    <strong>{item.productNameSnapshot || 'محصول بدون عنوان'}</strong>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="orders-v1__no-products">محصولی برای این سفارش ثبت نشده است.</p>
          )}
        </>
      )}
    </div>
  );
}
export function Orders() {
  const { user } = useApp();
  const token = user?.token || '';
  return <OrdersList key={token} token={token} />;
}
function OrdersList({ token }: { token: string }) {
  const reducedMotion = useReducedMotion();
  const [page, setPage] = useState(1),
    [take, setTake] = useState(10),
    [attempt, setAttempt] = useState(0),
    [data, setData] = useState<OrderPage | null>(null),
    [error, setError] = useState<Error | null>(null),
    [opened, setOpened] = useState<number | null>(null);
  const listRef = usePaginationScroll(page);
  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Never retain the previous account/page while its replacement request is pending.
    setData(null);
    setError(null);
    setOpened(null);
    if (token)
      getOrders(token, page, take, controller.signal)
        .then((value) => {
          if (!controller.signal.aborted) setData(value);
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e);
        });
    return () => controller.abort();
  }, [token, page, take, attempt]);
  return (
    <section
      ref={listRef}
      className="orders-v1 pagination-list-start"
      dir="rtl"
      aria-label="سفارش‌های من"
    >
      <header className="orders-v1__header">
        <div className="orders-v1__heading">
          <h2>
            <span className="profile-info__header-icon" aria-hidden="true">
              <i className="fa-solid fa-bag-shopping" />
            </span>
            <span className="profile-form__title">سفارش‌های من</span>
          </h2>
        </div>
        <button
          className="theme-button theme-button--ghost"
          disabled={!data && !error}
          onClick={() => setAttempt((x) => x + 1)}
        >
          <i className="fa-solid fa-arrows-rotate" aria-hidden="true" />
          به‌روزرسانی
        </button>
      </header>
      <div className="orders-v1__toolbar">
        <label className="orders-v1__page-size">
          نمایش
          <SiteSelect
            aria-label="تعداد سفارش در هر صفحه"
            value={take}
            onValueChange={(value) => {
              setTake(Number(value));
              setPage(1);
            }}
            options={[5, 10, 20].map((n) => ({ value: n, label: money(n) }))}
          />
          سفارش در هر صفحه
        </label>
      </div>
      {error ? (
        <Failure error={error} retry={() => setAttempt((x) => x + 1)} />
      ) : !data ? (
        <div role="status" className="orders-v1__empty">
          در حال دریافت سفارش‌ها…
        </div>
      ) : !data.items?.length ? (
        <div className="orders-v1__empty">
          <h3>{page === 1 ? 'هنوز سفارشی ثبت نکرده‌اید' : 'این صفحه سفارشی ندارد'}</h3>
          <p>پس از ثبت سفارش، جزئیات آن اینجا نمایش داده می‌شود.</p>
          {page > 1 ? (
            <button className="theme-button theme-button--ghost" onClick={() => setPage(1)}>
              صفحه اول
            </button>
          ) : (
            <Link className="theme-button theme-button--primary" href="/special-remixes">
              مشاهده ریمیکس‌ها
            </Link>
          )}
        </div>
      ) : (
        <div className="orders-v1__list">
          {data.items.map((order) => (
            <article key={order.id} className="orders-v1__card">
              <div className="orders-v1__summary">
                <div className="orders-v1__identity">
                  <h3>
                    <i className="fa-regular fa-calendar" aria-hidden="true" /> سفارش{' '}
                    {money(order.id)}
                  </h3>
                  <div className="orders-v1__meta">
                    <time dateTime={order.createdAtUtc}>{date(order.createdAtUtc)}</time>
                  </div>
                </div>
                <span
                  className={`orders-v1__badge orders-v1__badge--${String(order.status).toLowerCase()}`}
                >
                  <i
                    className={`fa-solid fa-${orderStatusIcon(order.status)}`}
                    aria-hidden="true"
                  />
                  {orderStatus(order.status)}
                </span>
                <div className="orders-v1__payment">
                  <strong className="orders-v1__amount">
                    <bdi className="price-value" dir="ltr">
                      {money(order.totalAmountRial / 10)} <small>تومان</small>
                    </bdi>
                  </strong>
                  <div className="orders-v1__actions">
                    {canContinuePayment(order) && (
                      <Link
                        className="theme-button theme-button--primary orders-v1__pay"
                        href={'/checkout?orderId=' + order.id}
                      >
                        ادامه پرداخت
                        <i className="fas fa-arrow-left" aria-hidden="true" />
                      </Link>
                    )}
                    <button
                      className="theme-button theme-button--ghost orders-v1__details-toggle"
                      aria-expanded={opened === order.id}
                      aria-controls={`order-details-${order.id}`}
                      onClick={() => setOpened(opened === order.id ? null : order.id)}
                    >
                      <i
                        className={`fa-solid fa-${opened === order.id ? 'chevron-up' : 'cube'}`}
                        aria-hidden="true"
                      />
                      {opened === order.id ? 'بستن' : 'محصولات'}
                    </button>
                  </div>
                </div>
              </div>
              <AnimatePresence initial={false}>
                {opened === order.id && (
                  <motion.div
                    key="details"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{
                      duration: reducedMotion ? 0 : 0.45,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    style={{ overflow: 'hidden' }}
                  >
                    <Details id={order.id} token={token} />
                  </motion.div>
                )}
              </AnimatePresence>
            </article>
          ))}
        </div>
      )}
      {data && data.paging.totalPage > 1 && (
        <nav className="orders-v1__pagination" aria-label="صفحات سفارش‌ها">
          <button
            className="theme-button theme-button--ghost"
            disabled={page <= 1}
            onClick={() => setPage((x) => x - 1)}
          >
            قبلی
          </button>
          <span aria-live="polite">
            صفحه {money(page)} از {money(data.paging.totalPage)}
          </span>
          <button
            className="theme-button theme-button--ghost"
            disabled={page >= data.paging.totalPage}
            onClick={() => setPage((x) => x + 1)}
          >
            بعدی
          </button>
        </nav>
      )}
    </section>
  );
}
