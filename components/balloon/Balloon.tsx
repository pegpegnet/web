'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Suspense, lazy, useState } from 'react';
import { useQuality } from '@/components/three/QualityProvider';

const Scene = lazy(() => import('./BalloonCanvas'));

/** The old pegpeg.net logo (public/pegpeg-logo.png), in its own blue. */
export function Logo({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`block h-[18px] w-20 bg-[#1d5f94] [mask:url(/pegpeg-logo.png)_center/contain_no-repeat] ${className}`} />;
}

/**
 * A foil balloon "p" afloat in a photo studio, to push, bat, grab and throw, filling the window behind
 * the page. On the home page it floats in the middle; with `corner` (project pages) it keeps to the
 * top left, smaller. The 3D loads after the page; without WebGL (or if the browser takes it away) a
 * plain "p" stands in. With `home`, tapping the balloon goes there (dragging still throws it).
 */
export function Balloon({ corner = false, home }: { corner?: boolean; home?: string }) {
  const quality = useQuality();
  const router = useRouter();
  const [lost, setLost] = useState(false);
  const webgl = quality && quality.tier !== 'off' && !lost;
  return (
    <div data-balloon className="fixed inset-0 overflow-hidden bg-[#bdcad4]">
      {webgl && (
        <Suspense fallback={null}>
          <Scene quality={quality} corner={corner} onLost={() => setLost(true)} onTap={home ? () => router.push(home) : undefined} />
        </Suspense>
      )}
      {quality && !webgl && (
        <p
          aria-hidden="true"
          className={`font-display leading-none text-[#1d5f94] ${corner ? 'absolute top-[4vmin] left-[6vmin] text-[24vmin]' : 'grid h-full place-items-center text-[50vmin]'}`}
        >
          p
        </p>
      )}
      {/* The same link for keyboards and screen readers (and taps, without WebGL), over the balloon's corner. */}
      {home && (
        <Link href={home} aria-label="PegPeg" className={`absolute top-0 left-0 h-[30vmin] w-[36vmin] focus-visible:outline-2 focus-visible:outline-[#1d5f94] ${webgl ? 'pointer-events-none' : ''}`} />
      )}
      {/* Project pages scroll over this spot, so only at home. */}
      {!corner && <Logo className="pointer-events-none absolute top-6 left-6" />}
    </div>
  );
}
