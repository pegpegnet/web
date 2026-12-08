import type { Metadata } from 'next';
import Link from 'next/link';
import { RevealImage } from '@/components/project/RevealImage';
import { VideoFacade } from '@/components/project/VideoFacade';
import { alternates, href, type Locale } from '@/lib/i18n';
import { getProject, image, textOf } from '@/lib/projects';
import { languageAlternates } from '@/lib/seo';
import { getDictionary } from '@/content/i18n';
import { Balloon } from './Balloon';
import { Languages, shortProjects } from './ProjectsMenu';

const label = 'text-[12px] font-medium uppercase tracking-[0.08em] text-[#14263a]/55';
const heading = 'font-apple font-semibold tracking-[-0.02em] text-[#0f2d4a]';

function load(slug: string, locale: Locale) {
  const project = getProject(slug);
  if (!project) throw new Error(`No project ${slug}`);
  return { project, text: textOf(project, locale) };
}

/** For the short English pages; the Spanish and Catalan ones share app/[locale]/[section]/[slug]/. */
export function projectMetadata(slug: string): Metadata {
  const { project, text } = load(slug, 'en');
  const cover = project.cover ? image(project.cover) : undefined;
  return {
    title: text.name,
    description: text.summary,
    alternates: languageAlternates('en', 'projects', slug),
    openGraph: cover ? { images: [{ url: cover.src, width: cover.width, height: cover.height }] } : undefined,
  };
}

/**
 * A project page with the balloon: it keeps to the top left (tap it to go home), the project fills the
 * rest, set in Apple's system face. The text sits over the balloon's studio, so it only takes the pointer
 * where there is something to press. In English at its short address, in Spanish and Catalan at the old one.
 */
export function BalloonProject({ locale, slug }: { locale: Locale; slug: string }) {
  const { project, text } = load(slug, locale);
  const t = getDictionary(locale);
  const cover = project.cover ? image(project.cover) : null;
  const gallery = project.gallery.map(image);
  const kinds = [...new Set(project.kinds.map((k) => t.work.kinds[k]))].join(', ');
  const more = shortProjects(locale).filter((p) => p.slug !== slug);

  return (
    <>
      <Balloon corner home={href(locale)} />
      {/* Where the home page has it; a backing so the text scrolling under it doesn't show through. */}
      <Languages locale={locale} links={alternates('projects', slug)} className="fixed top-5 right-3 z-10 rounded-full bg-[#bdcad4]/85 px-3 py-1" />
      <main id="main" className="pointer-events-none relative font-apple text-[#14263a] px-6 pt-[42svh] pb-24 md:pt-20 md:pr-[6vw] md:pl-[36vw] lg:pl-[30vw]">
        <div className="pointer-events-auto max-w-[46rem]">
          <h1 className={`text-[clamp(2.75rem,1.8rem+3.5vw,5rem)] leading-[1.05] ${heading}`}>{text.name}</h1>
          <p className="mt-5 max-w-[40ch] text-step-1 leading-relaxed text-[#14263a]/80">{text.summary}</p>

          <dl className="mt-10 grid gap-6 border-y border-[#14263a]/15 py-7 sm:grid-cols-3">
            <div>
              <dt className={label}>{t.project.kind}</dt>
              <dd className="mt-1.5">{kinds}</dd>
            </div>
            {project.platforms.length > 0 && (
              <div>
                <dt className={label}>{t.project.platforms}</dt>
                <dd className="mt-1.5">{project.platforms.join(', ')}</dd>
              </div>
            )}
            {project.year && (
              <div>
                <dt className={label}>{t.project.year}</dt>
                <dd className="mt-1.5 tabular-nums">{project.year}</dd>
              </div>
            )}
          </dl>
          {project.links.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2">
              {project.links.map((l) => (
                <li key={l.href}>
                  <a
                    href={l.href}
                    rel="external"
                    className="inline-block rounded-full bg-[#1d5f94] px-4 py-2 text-[15px] font-medium text-white no-underline transition-colors hover:bg-[#0f3a5f]"
                  >
                    {l.label[locale]} <span aria-hidden="true">↗</span>
                  </a>
                </li>
              ))}
            </ul>
          )}

          {cover && <RevealImage {...cover} alt={text.name} eager className="mt-12 w-full" />}

          {text.sections.map((s) => (
            <section key={s.heading} className="mt-14">
              <h2 className={`text-[clamp(1.5rem,1.25rem+0.9vw,2rem)] ${heading}`}>{s.heading}</h2>
              <div className="mt-5 space-y-4 text-step-1 leading-relaxed text-[#14263a]/85">
                {s.body.map((b) => (
                  <p key={b}>{b}</p>
                ))}
                {s.list && (
                  <ul className="space-y-2.5">
                    {s.list.map((li) => (
                      <li key={li} className="flex gap-4">
                        <span aria-hidden="true" className="mt-[0.7em] h-1.5 w-1.5 shrink-0 rounded-full bg-[#1d5f94]" />
                        <span>{li}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ))}

          {gallery.length > 0 && (
            <div className="mt-14 grid items-center gap-5 sm:grid-cols-2">
              {/* Wide pictures take the full width; small old ones never grow past their own size. */}
              {gallery.map((img, i) => (
                <div key={img.src} className={`w-full justify-self-center ${img.width >= 900 ? 'sm:col-span-2' : ''}`} style={{ maxWidth: img.width }}>
                  <RevealImage {...img} alt={`${text.name}, ${i + 1}`} />
                </div>
              ))}
            </div>
          )}

          {project.youtube && (
            <div className="mt-14">
              <VideoFacade id={project.youtube} title={text.name} poster={cover?.src} label={t.project.video} />
            </div>
          )}

          {project.press && (
            <section className="mt-14">
              <h2 className={`text-[clamp(1.5rem,1.25rem+0.9vw,2rem)] ${heading}`}>{t.project.press}</h2>
              <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
                {project.press.map((p) => (
                  <li key={p.href}>
                    <a href={p.href} rel="external" className="underline decoration-1 underline-offset-4 hover:text-[#1d5f94]">
                      {p.name}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <nav aria-label={t.project.more} className="mt-20 border-t border-[#14263a]/15 pt-7">
            <p className={label}>{t.project.more}</p>
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-step-1">
              {more.map((p) => (
                <li key={p.slug}>
                  <Link href={p.href} className="text-[#1d5f94] no-underline hover:text-[#0f3a5f]">
                    {p.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </main>
    </>
  );
}
