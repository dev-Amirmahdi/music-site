export type OrderDetail = {
  id: number;
  productId: number;
  productNameSnapshot: string | null;
  quantity: number;
  unitPriceRial: number;
  lineTotalRial: number;
};
export type Order = {
  id: number;
  type: number | string;
  status: number | string;
  totalAmountRial: number;
  createdAtUtc: string;
  paidAtUtc: string | null;
  details: OrderDetail[] | null;
};
export type OrderPage = {
  items: Order[] | null;
  paging: { currentPage: number; take: number; totalPage: number; totalItem: number };
};
export type CreatedMusicOrder = { orderId: number; totalAmountRial: number };
export type PurchaseSummary = { totalPaidRial: number; purchaseCount: number };
export class OrdersApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'OrdersApiError';
  }
}
async function request<T>(
  path: string,
  token: string,
  signal?: AbortSignal,
  body?: object,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch('/api/backend/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      cache: 'no-store',
      signal,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new OrdersApiError(0, 'ارتباط با سرور برقرار نشد. دوباره تلاش کنید.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.isSuccess !== true) {
    const errors = payload?.errors;
    const details = Array.isArray(errors)
      ? errors.join(' ')
      : errors && typeof errors === 'object'
        ? Object.values(errors).flat().join(' ')
        : '';
    throw new OrdersApiError(
      response.status,
      response.status === 401
        ? 'نشست شما معتبر نیست. دوباره وارد شوید.'
        : response.status === 403
          ? 'مجوز مشاهده سفارش‌ها را ندارید.'
          : response.status === 404
            ? 'سفارش پیدا نشد یا متعلق به حساب شما نیست.'
            : details ||
              payload?.message ||
              payload?.detail ||
              payload?.title ||
              'عملیات سفارش انجام نشد.',
    );
  }
  if (payload.value == null) throw new OrdersApiError(502, 'پاسخ سفارش از سرور کامل نیست.');
  return payload.value as T;
}
function positive(value: number) {
  if (!Number.isSafeInteger(value) || value < 1)
    throw new OrdersApiError(400, 'شناسه یا شماره صفحه معتبر نیست.');
  return value;
}
export async function getOrders(token: string, page = 1, take = 10, signal?: AbortSignal) {
  const result = await request<OrderPage>(
    `Orders?Page=${positive(page)}&Take=${positive(take)}`,
    token,
    signal,
  );
  if (
    !result.paging ||
    !Number.isInteger(result.paging.totalPage) ||
    result.paging.totalPage < 0 ||
    !Number.isInteger(result.paging.totalItem) ||
    result.paging.totalItem < 0 ||
    (result.items != null && !Array.isArray(result.items))
  )
    throw new OrdersApiError(502, 'ساختار فهرست سفارش‌ها معتبر نیست.');
  return result;
}
// Purchase-only totals: wallet top-ups must not double-count spending.
export async function getPurchaseSummary(
  token: string,
  signal?: AbortSignal,
): Promise<PurchaseSummary> {
  const summary: PurchaseSummary = { totalPaidRial: 0, purchaseCount: 0 };
  const seen = new Set<number>();
  let page = 1;
  while (true) {
    const result = await getOrders(token, page, 50, signal);
    const items = result.items || [];
    if (!items.length && result.paging.totalItem > 0)
      throw new OrdersApiError(502, 'اطلاعات سفارش‌ها برای محاسبه آمار کامل نیست.');
    for (const order of items) {
      if (!Number.isSafeInteger(order.id) || order.id < 1)
        throw new OrdersApiError(502, 'شناسه سفارش برای محاسبه آمار معتبر نیست.');
      if (seen.has(order.id)) continue;
      seen.add(order.id);
      const status = String(order.status).toLowerCase();
      const type = String(order.type).toLowerCase();
      if ((status !== '2' && status !== 'paid') || (type !== '1' && type !== 'purchase')) continue;
      if (
        !Number.isSafeInteger(order.totalAmountRial) ||
        order.totalAmountRial < 0 ||
        !Number.isSafeInteger(summary.totalPaidRial + order.totalAmountRial)
      )
        throw new OrdersApiError(502, 'مبلغ سفارش برای محاسبه آمار معتبر نیست.');
      summary.totalPaidRial += order.totalAmountRial;
      summary.purchaseCount++;
    }
    if (page >= result.paging.totalPage) {
      if (seen.size !== result.paging.totalItem)
        throw new OrdersApiError(502, 'فهرست سفارش‌ها تغییر کرده است؛ آمار را به‌روزرسانی کنید.');
      return summary;
    }
    page++;
  }
}
export async function createMusicOrder(token: string, musicIds: number[]) {
  if (!Array.isArray(musicIds) || musicIds.length === 0)
    throw new OrdersApiError(400, 'حداقل یک موسیقی انتخاب کنید.');
  const uniqueIds = [...new Set(musicIds)];
  if (uniqueIds.some((musicId) => !Number.isSafeInteger(musicId) || musicId < 1))
    throw new OrdersApiError(400, 'شناسهٔ موسیقی معتبر نیست.');
  const result = await request<CreatedMusicOrder>('Orders', token, undefined, {
    musicIds: uniqueIds,
  });
  if (
    !Number.isSafeInteger(result.orderId) ||
    result.orderId < 1 ||
    !Number.isSafeInteger(result.totalAmountRial) ||
    result.totalAmountRial < 0
  )
    throw new OrdersApiError(502, 'پاسخ ثبت سفارش معتبر نیست.');
  return result;
}
export async function getOrder(token: string, id: number, signal?: AbortSignal) {
  const result = await request<Order>(`Orders/${positive(id)}`, token, signal);
  if (result.id !== id || (result.details != null && !Array.isArray(result.details)))
    throw new OrdersApiError(502, 'جزئیات سفارش معتبر نیست.');
  return result;
}
