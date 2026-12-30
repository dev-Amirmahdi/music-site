import { paymentUrl, type PaymentRequest } from './payments';
export type WalletBalance = { balanceRial: number };
export type WalletTransaction = {
  id: number;
  orderId: number | null;
  paymentId: number | null;
  type: number;
  reason: number;
  amountRial: number;
  balanceAfterRial: number;
  dateCreated: string;
};
export type WalletPage = {
  items: WalletTransaction[] | null;
  paging: { currentPage: number; take: number; totalPage: number; totalItem: number };
};
export type WalletPayment = {
  orderId: number;
  walletTransactionId: number;
  amountRial: number;
  balanceAfterRial: number;
};
export class WalletApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'WalletApiError';
  }
}
function positive(n: number) {
  if (!Number.isSafeInteger(n) || n < 1) throw new WalletApiError(400, 'مبلغ یا شناسه معتبر نیست.');
  return n;
}
function moneyValue(n: number) {
  if (!Number.isSafeInteger(n) || n < 0)
    throw new WalletApiError(502, 'مبلغ دریافتی از سرور معتبر نیست.');
}
async function request<T>(
  path: string,
  token: string,
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch('/api/backend/Wallet/' + path, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      signal,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new WalletApiError(
      0,
      'ارتباط برقرار نشد. نتیجه درخواست مالی را پیش از اقدام جدید بررسی کنید.',
    );
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.isSuccess !== true) {
    const errors = payload?.errors;
    const detail = Array.isArray(errors)
      ? errors.join(' ')
      : errors && typeof errors === 'object'
        ? Object.values(errors).flat().join(' ')
        : '';
    throw new WalletApiError(
      response.status,
      response.status === 401
        ? 'نشست شما معتبر نیست. دوباره وارد شوید.'
        : response.status === 403
          ? 'مجوز دسترسی به کیف پول را ندارید.'
          : detail ||
            payload?.message ||
            payload?.detail ||
            payload?.title ||
            'درخواست کیف پول انجام نشد.',
    );
  }
  if (!payload.value || typeof payload.value !== 'object')
    throw new WalletApiError(502, 'پاسخ کیف پول کامل نیست.');
  return payload.value;
}
export async function getWalletBalance(token: string, signal?: AbortSignal) {
  const value = await request<WalletBalance>('balance', token, undefined, signal);
  moneyValue(value.balanceRial);
  return value;
}
export async function getWalletTransactions(
  token: string,
  page = 1,
  take = 10,
  type?: number,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ Page: String(positive(page)), Take: String(positive(take)) });
  if (type !== undefined) {
    if (type !== 1 && type !== 2) throw new WalletApiError(400, 'فیلتر گردش معتبر نیست.');
    query.set('Type', String(type));
  }
  const value = await request<WalletPage>('transactions?' + query, token, undefined, signal);
  const p = value.paging;
  if (
    !p ||
    !Number.isInteger(p.currentPage) ||
    p.currentPage < 1 ||
    !Number.isInteger(p.totalPage) ||
    p.totalPage < 0 ||
    !Number.isSafeInteger(p.totalItem) ||
    p.totalItem < 0 ||
    (value.items != null && !Array.isArray(value.items))
  )
    throw new WalletApiError(502, 'فهرست گردش‌های کیف پول معتبر نیست.');
  for (const item of value.items || []) {
    positive(item.id);
    if (!Number.isSafeInteger(item.amountRial))
      throw new WalletApiError(502, 'مبلغ گردش معتبر نیست.');
    moneyValue(item.balanceAfterRial);
  }
  return value;
}
export async function depositWallet(token: string, amountRial: number, requestId: string) {
  positive(amountRial);
  if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(requestId))
    throw new WalletApiError(400, 'شناسه درخواست شارژ معتبر نیست.');
  const value = await request<PaymentRequest>('deposit', token, { amountRial, requestId });
  positive(value.orderId);
  positive(value.paymentId);
  moneyValue(value.amountRial);
  if (value.amountRial !== amountRial)
    throw new WalletApiError(502, 'مبلغ شارژ با درخواست شما مطابقت ندارد.');
  value.paymentUrl = paymentUrl(value.paymentUrl);
  return value;
}
export async function payWithWallet(token: string, orderId: number) {
  const value = await request<WalletPayment>('pay', token, { orderId: positive(orderId) });
  if (value.orderId !== orderId) throw new WalletApiError(502, 'شناسه سفارش پرداخت مطابقت ندارد.');
  positive(value.walletTransactionId);
  moneyValue(value.amountRial);
  moneyValue(value.balanceAfterRial);
  return value;
}
export function parseRial(value: string) {
  const normalized = value
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace(/[٬,\s]/g, '');
  if (!/^\d+$/.test(normalized))
    throw new WalletApiError(400, 'مبلغ را به ریال و بدون اعشار وارد کنید.');
  return positive(Number(normalized));
}
