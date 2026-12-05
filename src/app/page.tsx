import { getOverview } from '@/lib/data';
import { getUser } from '@/lib/auth';
import MovieGoApp from '@/components/app/movie-go-app';
export const dynamic = 'force-dynamic';
// Resolve only the session flag on the server: no personal data is embedded in the guest tour.
export default async function HomePage() {
  const [films, user] = await Promise.all([getOverview(), getUser()]);
  return <MovieGoApp initialFilms={films} initialSignedIn={!!user} />;
}
