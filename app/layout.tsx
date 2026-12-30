import type { Metadata, Viewport } from 'next';
import '@/styles/tailwind.css';
import 'bootstrap/dist/css/bootstrap.rtl.css';
import '@fortawesome/fontawesome-free/css/all.min.css';
import '@/styles/legacy.scss';
import '@/styles/migration.scss';
import { Providers } from '@/components/providers';
import { Chrome } from '@/components/chrome';
import { ToastProvider } from '@/components/toast-provider';
import { readSettings } from '@/lib/site-settings';
import { readDisplay } from '@/lib/display-settings';
import { DisplaySettingsProvider } from '@/components/display-settings-provider';
import { readPageImages } from '@/lib/page-images';
import { PageImagesProvider } from '@/components/page-images-provider';
export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const settings = await readSettings();
  return { title: { default: settings.siteName, template: `%s | ${settings.siteName}` }, description: settings.description, icons: { icon: settings.faviconUrl } };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };
const themeBootstrap = `(function(){try{var t=localStorage.getItem('red-club-theme');document.documentElement.setAttribute('data-theme',t==='light'?'light':'dark')}catch(e){document.documentElement.setAttribute('data-theme','dark')}})()`;
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [settings, display, images] = await Promise.all([readSettings(), readDisplay(), readPageImages()]);
  return (
    <html
      lang="fa"
      dir="rtl"
      data-theme="dark"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body>
        <ToastProvider>
          <DisplaySettingsProvider settings={display}><PageImagesProvider images={images}><Providers>
            <Chrome settings={settings}>{children}</Chrome>
          </Providers></PageImagesProvider></DisplaySettingsProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
