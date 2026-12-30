import type { NextConfig } from 'next';
const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  sassOptions: { silenceDeprecations: ['legacy-js-api', 'import'] },
};
export default nextConfig;
