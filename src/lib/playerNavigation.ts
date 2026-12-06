import type { MediaType } from "./providers/types";

const PLAYER_ORIGIN = "streamingPlayerOrigin";

type BrowserNavigation = {
  currentEntry: NavigationHistoryEntry | null;
  entries: () => NavigationHistoryEntry[];
  traverseTo: (key: string) => {
    committed: Promise<NavigationHistoryEntry>;
    finished: Promise<NavigationHistoryEntry>;
  };
};

export function playerHref(type: MediaType, tmdbId: number, season = 1, episode = 1) {
  return type === "tv" ? `/play/tv/${tmdbId}/${season}/${episode}` : `/play/movie/${tmdbId}`;
}

export function rememberPlayerOrigin(pathname: string) {
  window.history.replaceState({ ...window.history.state, [PLAYER_ORIGIN]: pathname }, "");
}

export function leavePlayer(type: MediaType, tmdbId: number, season: number, episode: number, router: {
  back: () => void;
  replace: (path: string, options: { scroll: boolean }) => void;
}) {
  const detailsPath = Number.isSafeInteger(tmdbId) && tmdbId > 0 ? `/title/${type}/${tmdbId}` : "/";
  const hasEpisode = type === "tv" && Number.isSafeInteger(season) && season > 0 && Number.isSafeInteger(episode) && episode > 0;
  const detailsHref = detailsPath !== "/" && hasEpisode ? `${detailsPath}?season=${season}&episode=${episode}` : detailsPath;
  const navigation = (window as Window & { navigation?: BrowserNavigation }).navigation;
  const replace = () => router.replace(detailsHref, { scroll: false });

  if (navigation?.currentEntry) {
    const previous = navigation.entries()[navigation.currentEntry.index - 1];
    const previousUrl = previous?.url ? new URL(previous.url) : null;
    if (previousUrl?.origin === window.location.origin && previousUrl.pathname === detailsPath) {
      const playerUrl = window.location.href;
      const { committed, finished } = navigation.traverseTo(previous.key);
      void Promise.all([committed, finished]).catch(() => {
        if (window.location.href === playerUrl) replace();
      });
      return;
    }
  } else if (window.history.state?.[PLAYER_ORIGIN] === detailsPath) {
    router.back();
    return;
  }

  replace();
}
