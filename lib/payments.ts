export type PaymentRequest = {
  orderId: number;
  paymentId: number;
  amountRial: number;
  paymentUrl: string;
};
export type VerifiedPayment = {
  orderId: number;
  paymentId: number;
  refId: string | null;
  message?: string;
};
export class PaymentsApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'PaymentsApiError';
  }
}
function id(value: number) {
  if (!Number.isSafeInteger(value) || value < 1)
    throw new PaymentsApiError(400, 'شناسه معتبر نیست.');
  return value;
}
function amount(value: number) {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new PaymentsApiError(502, 'مبلغ دریافتی از سرور معتبر نیست.');
}
async function request<T>(
  path: string,
  token?: string,
  body?: object,
  onMessage?: (message: string) => void,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch('/api/backend/Payments/' + path, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new PaymentsApiError(
      0,
      'ارتباط قطع شد؛ نتیجه درخواست مشخص نیست. پیش از ثبت سفارش مجدد، سفارش‌های خود را بررسی کنید.',
    );
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.isSuccess !== true) {
    const errors = result?.errors;
    const detail = Array.isArray(errors)
      ? errors.join(' ')
      : errors && typeof errors === 'object'
        ? Object.values(errors).flat().join(' ')
        : '';
    throw new PaymentsApiError(
      response.status,
      [typeof result?.message === 'string' ? result.message : '', detail]
        .filter(Boolean)
        .join('\n') ||
        result?.detail ||
        result?.title ||
        (response.status === 401
          ? 'برای ادامه دوباره وارد حساب شوید.'
          : response.status === 403
            ? 'مجوز انجام این پرداخت را ندارید.'
            : 'درخواست پرداخت انجام نشد.'),
    );
  }
  if (!result.value || typeof result.value !== 'object')
    throw new PaymentsApiError(502, 'پاسخ پرداخت از سرور کامل نیست.');
  if (typeof result.message === 'string') onMessage?.(result.message);
  return result.value;
}
export function paymentUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new PaymentsApiError(502, 'نشانی درگاه معتبر نیست.');
  }
  if (url.protocol !== 'https:' || url.username || url.password)
    throw new PaymentsApiError(502, 'نشانی درگاه معتبر نیست.');
  // Explicit deployment policy, independent of NODE_ENV: deployed builds may use sandbox.
  const mode = process.env.NEXT_PUBLIC_PAYMENT_MODE || 'sandbox';
  let origins: string[];
  if (mode === 'sandbox') {
    // Provider documentation: https://www.zarinpal.com/docs/paymentGateway/sandBox
    origins = ['https://sandbox.zarinpal.com'];
  } else if (mode === 'production') {
    try {
      origins = (process.env.NEXT_PUBLIC_PAYMENT_ALLOWED_ORIGINS || '').split(',').map((entry) => {
        const configured = new URL(entry.trim());
        if (
          configured.protocol !== 'https:' ||
          configured.username ||
          configured.password ||
          configured.pathname !== '/' ||
          configured.search ||
          configured.hash
        )
          throw new Error('Invalid payment origin');
        return configured.origin;
      });
    } catch {
      throw new PaymentsApiError(503, 'تنظیمات امن درگاه پرداخت کامل نیست.');
    }
  } else {
    throw new PaymentsApiError(503, 'تنظیمات امن درگاه پرداخت کامل نیست.');
  }
  if (!origins.includes(url.origin)) throw new PaymentsApiError(502, 'نشانی درگاه معتبر نیست.');
  return url.href;
}
export async function requestPayment(token: string, orderId: number) {
  const result = await request<PaymentRequest>('request', token, { orderId: id(orderId) });
  if (result.orderId !== orderId)
    throw new PaymentsApiError(502, 'شناسه سفارش پرداخت مطابقت ندارد.');
  id(result.paymentId);
  amount(result.amountRial);
  result.paymentUrl = paymentUrl(result.paymentUrl);
  return result;
}
const verifying = new Map<string, Promise<VerifiedPayment>>();
export function verifyPayment(authority: string, status: string): Promise<VerifiedPayment> {
  if (!authority.trim() || !status.trim() || authority.length > 512 || status.length > 64)
    return Promise.reject(new PaymentsApiError(400, 'اطلاعات بازگشت درگاه کامل نیست.'));
  const query = new URLSearchParams({ authority, status }).toString();
  const existing = verifying.get(query);
  if (existing) return existing;
  let message: string | undefined;
  const promise = request<VerifiedPayment>('callback?' + query, undefined, undefined, (value) => {
    message = value;
  })
    .then((result) => {
      id(result.orderId);
      id(result.paymentId);
      if (result.refId != null && typeof result.refId !== 'string')
        throw new PaymentsApiError(502, 'شماره پیگیری معتبر نیست.');
      return { ...result, message };
    })
    .finally(() => verifying.delete(query));
  verifying.set(query, promise);
  return promise;
}
