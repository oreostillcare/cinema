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

export function playerReturnTo(raw: string | null, type: MediaType, tmdbId: number) {
  const fallback = Number.isSafeInteger(tmdbId) && tmdbId > 0 ? `/title/${type}/${tmdbId}` : "/";
  if (!raw?.startsWith("/") || raw.startsWith("//") || /[\\\x00-\x1f\x7f]/.test(raw)) return fallback;
  try {
    const url = new URL(raw, "https://streaming.invalid");
    const browsingPage = /^(?:\/|\/title\/(?:movie|tv)\/[1-9]\d*\/?|\/actor\/[1-9]\d*\/?)$/;
    if (url.origin !== "https://streaming.invalid" || !browsingPage.test(url.pathname)) return fallback;
    return url.pathname + url.search + url.hash;
  } catch { return fallback; }
}

export function playerHref(type: MediaType, tmdbId: number, returnTo: string, season = 1, episode = 1) {
  const path = type === "tv" ? `/play/tv/${tmdbId}/${season}/${episode}` : `/play/movie/${tmdbId}`;
  const query = new URLSearchParams({ returnTo: playerReturnTo(returnTo, type, tmdbId) });
  return `${path}?${query}`;
}

export function rememberPlayerOrigin(pathname: string) {
  window.history.replaceState({ ...window.history.state, [PLAYER_ORIGIN]: pathname }, "");
}

export function leavePlayer(returnTo: string, router: {
  back: () => void;
  replace: (path: string, options: { scroll: boolean }) => void;
}) {
  const target = new URL(returnTo, window.location.origin);
  const navigation = (window as Window & { navigation?: BrowserNavigation }).navigation;
  const replace = () => router.replace(returnTo, { scroll: false });

  if (navigation?.currentEntry) {
    const previous = navigation.entries()[navigation.currentEntry.index - 1];
    const previousUrl = previous?.url ? new URL(previous.url) : null;
    if (previousUrl?.pathname === target.pathname
      && (!target.search || previousUrl.search === target.search)
      && (!target.hash || previousUrl.hash === target.hash)) {
      const playerUrl = window.location.href;
      const { committed, finished } = navigation.traverseTo(previous.key);
      void Promise.all([committed, finished]).catch(() => {
        if (window.location.href === playerUrl) replace();
      });
      return;
    }
  } else if (window.history.state?.[PLAYER_ORIGIN] === target.pathname) {
    router.back();
    return;
  }

  replace();
}
