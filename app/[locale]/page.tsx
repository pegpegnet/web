import { notFound } from 'next/navigation';
import { alternates, href, isLocale } from '@/lib/i18n';
import { getDictionary } from '@/content/i18n';
import { Balloon } from '@/components/balloon/Balloon';
import { Languages, ProjectsMenu } from '@/components/balloon/ProjectsMenu';
import { ContactAt } from '@/components/balloon/ContactAt';

/** The home page is a single foil balloon "p", with a small menu of projects in the corner. */
export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  return (
    <main id="main">
      <h1 className="sr-only">PegPeg</h1>
      <Balloon />
      <Languages locale={locale} links={alternates()} className="fixed top-6 right-6 z-10" />
      <ProjectsMenu locale={locale} />
      <ContactAt locale={locale} href={href(locale, 'contact')} t={t.contact} close={t.nav.close} className="fixed bottom-6 left-6 z-10" />
    </main>
  );
}
