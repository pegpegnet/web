import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { locales, isLocale } from '@/lib/i18n';
import { getDictionary } from '@/content/i18n';
import { languageAlternates } from '@/lib/seo';
import { ScrollRestoration } from '@/components/motion/ScrollRestoration';
import { PageTransition } from '@/components/motion/PageTransition';
import { QualityProvider } from '@/components/three/QualityProvider';
import '../globals.css';

export const dynamicParams = false;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDictionary(locale);
  return {
    metadataBase: new URL('https://pegpeg.net'),
    title: { default: t.meta.title, template: '%s | PegPeg' },
    description: t.meta.description,
    alternates: languageAlternates(locale),
    openGraph: { siteName: 'PegPeg', locale: { es: 'es_ES', en: 'en_GB', ca: 'ca_ES' }[locale], type: 'website' },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  return (
    <html lang={locale} data-scroll-behavior="smooth">
      <body>
        <a
          href="#main"
          className="fixed top-2 left-2 z-[100] -translate-y-24 rounded-full bg-starlight px-4 py-2 text-space focus:translate-y-0"
        >
          {t.nav.skip}
        </a>
        <QualityProvider>
          <ScrollRestoration />
          {children}
          <PageTransition />
        </QualityProvider>
      </body>
    </html>
  );
}
