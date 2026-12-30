import { HomePage } from '@/components/music-pages';
import { readHome } from '@/lib/home-settings';

export default async function Page() {
  return <HomePage content={await readHome()} />;
}
