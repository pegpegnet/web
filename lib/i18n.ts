/**
 * Languages and URLs. Every page lives under a language prefix (/en/, /es/, /ca/), and section
 * names are translated in the URL, matching the addresses of the previous site.
 */
export const locales = ['es', 'en', 'ca'] as const;
export type Locale = (typeof locales)[number];
/**
 * For browsers in none of our languages, and hreflang's x-default. There is no language switch: the
 * bare domain picks from the browser's language (public/.htaccess), and each page's hreflang links
 * point search engines to the others.
 */
export const defaultLocale: Locale = 'en';

export const localeNames: Record<Locale, string> = { es: 'Español', en: 'English', ca: 'Català' };

export const segments = {
  projects: { es: 'proyectos', en: 'projects', ca: 'projectes' },
  contact: { es: 'contacto', en: 'contact', ca: 'contacte' },
  sent: { es: 'enviado', en: 'sent', ca: 'enviat' },
  notSent: { es: 'noenviado', en: 'not-sent', ca: 'no-enviat' },
} as const satisfies Record<string, Record<Locale, string>>;

export type Section = keyof typeof segments;

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

/**
 * Some projects have a short English address at the root, which replaces /en/projects/<slug>/ (the old
 * address redirects there: see public/.htaccess). Each needs a page in app/(short)/.
 */
export const shortPaths: Record<string, string> = {
  'telegram-bot-instagram-preview': 'socialpreviewbot',
  'app-visionos-yutub': 'yutub',
  'app-iphone-pong': 'pong-game',
  'youtube-mix-videos': 'mixmastertube',
};

/** Absolute URL path, always with a trailing slash: href('en', 'projects', 'forest') → /en/projects/forest/ */
export function href(locale: Locale, section?: Section, slug?: string): string {
  const short = locale === 'en' && section === 'projects' && slug ? shortPaths[slug] : undefined;
  if (short) return `/${short}/`;
  const parts: string[] = [locale];
  if (section) parts.push(segments[section][locale]);
  if (slug) parts.push(slug);
  return `/${parts.join('/')}/`;
}

/** Which section a translated URL segment belongs to in a language. */
export function sectionFor(locale: Locale, segment: string): Section | undefined {
  return (Object.keys(segments) as Section[]).find((s) => segments[s][locale] === segment);
}

/** The same page in every language, for the language switch and hreflang. */
export function alternates(section?: Section, slug?: string): Record<Locale, string> {
  return Object.fromEntries(locales.map((l) => [l, href(l, section, slug)])) as Record<Locale, string>;
}

/** The current page in every language, worked out from its path (for the language switch). */
export function alternatesFromPath(pathname: string): Record<Locale, string> | null {
  const [first, second, third] = pathname.split('/').filter(Boolean);
  if (!first || !isLocale(first)) return null;
  const section = second ? sectionFor(first, second) : undefined;
  if (second && !section) return null;
  return alternates(section, third);
}
