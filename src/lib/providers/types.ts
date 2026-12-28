export type MediaType = "movie" | "tv";
export type IframeProfile = "strict" | "compatibility";
export type IframePermission = "allow-same-origin" | "allow-forms" | "allow-presentation" | "allow-storage-access-by-user-activation";
export type AnimeIdType = "tmdb" | "anilist" | "mal" | "provider";
export type AnimeNumbering = "season" | "absolute";
export type AnimeAudio = "sub" | "dub" | "original";
export interface IframePlaybackSettings {
  iframeProfile: IframeProfile;
  iframePermissions: IframePermission[];
  iframeSendOrigin: boolean;
}
export interface IframeSettings extends IframePlaybackSettings {
  iframeDocumentation: string | null;
}
export interface ProviderInput extends IframeSettings {
  iframeRefusal: string | null;
  name: string;
  baseUrl: string;
  movieTemplate: string | null;
  tvTemplate: string | null;
  enabled: boolean;
  isDefault: boolean;
  playbackMode: "embed" | "video" | "hls";
  animeEnabled: boolean;
  subtitleTemplate: string | null;
  animeIdType: AnimeIdType;
  animeNumbering: AnimeNumbering;
  animeTemplate: string | null;
  animeDubTemplate: string | null;
  animeSubtitleTemplate: string | null;
}
export interface Provider extends ProviderInput {
  /** Server-derived download permission; never accepted from provider input. */
  downloadEnabled?: boolean;
  id: string;
  priority: number;
  createdAt: number;
  updatedAt: number;
}
