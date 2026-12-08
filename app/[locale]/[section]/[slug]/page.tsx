import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { locales, segments, isLocale, sectionFor, shortPaths } from '@/lib/i18n';
import { getProject, image, projects, textOf } from '@/lib/projects';
import { getDictionary } from '@/content/i18n';
import { ProjectPage } from '@/components/project/ProjectPage';
import { languageAlternates } from '@/lib/seo';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { BalloonProject } from '@/components/balloon/BalloonProject';

export const dynamicParams = false;

type Params = Promise<{ locale: string; section: string; slug: string }>;

export function generateStaticParams() {
  // Projects with a short English address get their English page there instead (app/(short)/).
  return locales.flatMap((locale) =>
    projects.filter((p) => locale !== 'en' || !shortPaths[p.slug]).map((p) => ({ locale, section: segments.projects[locale], slug: p.slug })),
  );
}

async function resolve(params: Params) {
  const { locale, section, slug } = await params;
  if (!isLocale(locale) || sectionFor(locale, section) !== 'projects') notFound();
  const project = getProject(slug);
  if (!project) notFound();
  return { locale, project, text: textOf(project, locale) };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, project, text } = await resolve(params);
  const cover = project.cover ? image(project.cover) : undefined;
  return {
    title: text.name,
    description: text.summary,
    alternates: languageAlternates(locale, 'projects', project.slug),
    openGraph: cover ? { images: [{ url: cover.src, width: cover.width, height: cover.height }] } : undefined,
  };
}

export default async function Page({ params }: { params: Params }) {
  const { locale, project } = await resolve(params);
  // The projects with a short English address get the balloon in every language.
  if (shortPaths[project.slug]) return <BalloonProject locale={locale} slug={project.slug} />;
  const t = getDictionary(locale);
  return (
    <>
      <Header locale={locale} t={t.nav} system={t.universe.back} />
      <ProjectPage locale={locale} project={project} t={t} />
      <Footer locale={locale} t={t} />
    </>
  );
}
