import { redirect } from 'next/navigation';

// The gateway uses the backend-shaped URL on the website origin.
// Keep verification in the existing result flow and preserve the gateway query.
export default async function GatewayReturn({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (Array.isArray(value)) value.forEach((item) => query.append(key, item));
    else if (value !== undefined) query.set(key, value);
  }
  redirect('/payments/callback' + (query.size ? '?' + query.toString() : ''));
}
