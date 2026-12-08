import Link from 'next/link';
import { href, localeNames, locales, segments, shortPaths, type Locale } from '@/lib/i18n';
import { getProject, textOf } from '@/lib/projects';

/** The projects with a short address, by name, for menus and "more" lists. */
export function shortProjects(locale: Locale) {
  return Object.keys(shortPaths).map((slug) => ({ slug, name: textOf(getProject(slug)!, locale).name, href: href(locale, 'projects', slug) }));
}

/** A small "projects" at the bottom right of the home page that opens a short list above it. */
export function ProjectsMenu({ locale }: { locale: Locale }) {
  return (
    <details className="fixed right-6 bottom-6 z-10 font-ui text-[13px] leading-[18px] text-[#1d5f94]">
      <summary className="cursor-pointer list-none select-none hover:text-[#0f3a5f] [&::-webkit-details-marker]:hidden">
        {segments.projects[locale]}
      </summary>
      <ul className="absolute right-0 bottom-full mb-3 space-y-1.5 text-right whitespace-nowrap lowercase">
        {shortProjects(locale).map((p) => (
          <li key={p.slug}>
            <Link href={p.href} className="no-underline hover:text-[#0f3a5f]">
              {p.name}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** es · en · ca, as on the old site: each to this same page in that language. */
export function Languages({ locale, links, className = '' }: { locale: Locale; links: Record<Locale, string>; className?: string }) {
  return (
    <ul aria-label="Language" className={`flex gap-3 font-ui text-[13px] leading-[18px] ${className}`}>
      {locales.map((l) => (
        <li key={l}>
          <a
            href={links[l]}
            hrefLang={l}
            lang={l}
            aria-label={localeNames[l]}
            aria-current={l === locale ? 'true' : undefined}
            className="text-[#1d5f94]/60 no-underline hover:text-[#0f3a5f] aria-[current=true]:text-[#0f2d4a]"
          >
            {l}
          </a>
        </li>
      ))}
    </ul>
  );
}
