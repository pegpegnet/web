import { BalloonProject, projectMetadata } from '@/components/balloon/BalloonProject';

export const metadata = projectMetadata('youtube-mix-videos');

export default function Page() {
  return <BalloonProject locale="en" slug="youtube-mix-videos" />;
}
