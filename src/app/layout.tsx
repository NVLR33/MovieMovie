import '@/components/profile/telegram-assistant.css';
import { analyticsSiteOrigin } from '@/lib/analytics';
import SiteAnalytics from '@/components/analytics/site-analytics';
import { MovieSessionProvider } from '@/components/app/movie-session';
import CinemaCursor from '@/components/shell/cinema-cursor';
import type { Metadata, Viewport } from 'next';
import { BRAND_NAME, BRAND_SOCIAL_IMAGE, DEFAULT_SITE_URL } from '@/lib/brand';
import type { ReactNode } from 'react';
// Fonts are bundled locally: production builds no longer depend on Google Fonts access.
import '@fontsource-variable/unbounded';
import '@fontsource-variable/golos-text';
import '@fontsource-variable/rubik/wght.css';
import './globals.css';
import '../components/shell/mobile-experience.css';
import '../components/shell/ambient-canvas.css';
import '../components/shell/cinema-hud.css';
import '../components/profile/cinema-passport.css';
import '../components/profile/memory-orbit.css';
import '../components/profile/collection-showcase.css';
import '../components/community/weekly-cinema-pulse.css';
import '../components/shell/site-settings.css';
import '../components/movie/series-navigation.css';
import '../components/catalog/catalog-discovery.css';
import '../styles/material-cards.css';
import '../styles/responsive-repairs.css';
import '../components/catalog/cinema-roulette.css';
import '../components/movie/material-cover.css';
import '../components/movie/material-player.css';
import '../components/movie/material-detail.css';
import '../components/world/location-showtimes.css';
import '../components/community/community-section.css';
import '../components/community/shared-cinema-choice.css';
import '../components/shell/header-account.css';
import '../components/shell/shell-navigation.css';
import '../styles/visual-system.css';
import '../styles/cinema-experience.css';
import '../styles/cinema-pages.css';
import '../components/profile/personal-cinema.css';
import '../components/community/community-cinema.css';
import '../components/community/cinema-conversations.css';
import '../components/community/cinema-together.css';
import '../components/games/cinema-play.css';
import '../components/games/cinema-arcade.css';
import '../styles/cinema-journeys.css';
import '../components/pet/cinema-pet-workspace.css';
import '../components/profile/cinema-year.css';
import '../components/profile/wrapped-story.css';
import '../components/community/birthdays.css';
import '../components/shell/site-premiere.css';
import '../components/auth/account-methods.css';
import '../components/profile/profile-tile-board.css';
import '../components/profile/profile-appearance-studio.css';
import '../components/profile/friend-profile.css';
import '../components/shell/guest-welcome.css';
import '../components/catalog/catalog-explorer.css';
import '../styles/cinema-finishing.css';
import '../components/movie/title-header-facts.css';
import '../components/movie/movie-comments.css';
import '../components/pet/pet-companion.css';
import '../components/shell/cinema-cursor.css';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', interactiveWidget: 'resizes-content' };

// [SEO:METADATA]
export const metadata: Metadata = {
  referrer: 'strict-origin',
  metadataBase: new URL(
    process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL
  ),

  title: {
    default: 'moviemovie — твоя киновселенная',
    template: '%s',
  },

  description:
    'Смотри, отмечай, оценивай. Твой личный киноархив будущего: фильмы, сериалы и аниме в одном месте.',

  openGraph: {
    type: 'website',
    locale: 'ru_RU',
    siteName: BRAND_NAME,
    title: 'moviemovie — твоя киновселенная',
    description:
      'Твоя киновселенная: фильмы, сериалы, аниме, оценки, достижения и друзья.',
    url: '/',
    images: [{ url: BRAND_SOCIAL_IMAGE, width: 1200, height: 630, alt: BRAND_NAME }],
  },

  twitter: {
    card: 'summary_large_image',
    title: 'moviemovie — твоя киновселенная',
    images: [BRAND_SOCIAL_IMAGE],
  },
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="ru">
      <body>
        <CinemaCursor />
        <MovieSessionProvider>{children}</MovieSessionProvider>
        <SiteAnalytics siteOrigin={analyticsSiteOrigin(process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL) || DEFAULT_SITE_URL} />
      </body>
    </html>
  );
}
