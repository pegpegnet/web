import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { QualityProvider } from '@/components/three/QualityProvider';
import '../globals.css';

// Projects with a short English address at the root (lib/i18n.ts shortPaths), each with the balloon.
export const metadata: Metadata = {
  metadataBase: new URL('https://pegpeg.net'),
  title: { default: 'PegPeg', template: '%s | PegPeg' },
  openGraph: { siteName: 'PegPeg', locale: 'en_GB', type: 'website' },
};

export default function ShortLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#bdcad4] text-[#14263a]">
        <QualityProvider>{children}</QualityProvider>
      </body>
    </html>
  );
}
