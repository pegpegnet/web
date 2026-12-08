import { BalloonProject, projectMetadata } from '@/components/balloon/BalloonProject';

export const metadata = projectMetadata('app-iphone-pong');

export default function Page() {
  return <BalloonProject locale="en" slug="app-iphone-pong" />;
}
