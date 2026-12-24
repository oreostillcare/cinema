import "server-only";
import Joi from "joi";
import type { ProviderInput } from "../../providers/types";
import { normalizeBaseUrl, validateTemplate } from "../../providers/templates";
import { iframePermissions } from "../../providers/iframe";
import { validateAnimeTemplate } from "../../providers/anime";
import ServiceError from "../ServiceError";

const schema = Joi.object({
  name: Joi.string().trim().min(1).max(80).required(),
  baseUrl: Joi.string().max(2048).required(),
  movieTemplate: Joi.string().trim().max(2048).empty("").allow(null).default(null),
  tvTemplate: Joi.string().trim().max(2048).empty("").allow(null).default(null),
  enabled: Joi.boolean().strict().default(true), isDefault: Joi.boolean().strict().default(false),
  playbackMode: Joi.string().valid("embed", "video", "hls").default("embed"),
  animeEnabled: Joi.boolean().strict().default(false),
  subtitleTemplate: Joi.string().trim().max(2048).empty("").allow(null).default(null),
  iframeProfile: Joi.string().valid("strict", "compatibility").default("strict"),
  iframePermissions: Joi.array().items(Joi.string().valid(...iframePermissions.map(permission => permission.token))).unique().max(iframePermissions.length).default([]),
  iframeSendOrigin: Joi.boolean().strict().default(false),
  iframeDocumentation: Joi.string().trim().max(1000).empty("").allow(null).default(null),
  iframeRefusal: Joi.string().trim().max(500).empty("").allow(null).default(null),
  animeIdType: Joi.string().valid("tmdb", "anilist", "mal", "provider").default("tmdb"),
  animeNumbering: Joi.string().valid("season", "absolute").default("season"),
  animeTemplate: Joi.string().trim().max(2048).empty("").allow(null).default(null),
  animeDubTemplate: Joi.string().trim().max(2048).empty("").allow(null).default(null),
  animeSubtitleTemplate: Joi.string().trim().max(2048).empty("").allow(null).default(null),
});
export function validateProvider(raw: unknown): ProviderInput {
  const { value, error } = schema.validate(raw, { allowUnknown: false, convert: true });
  if (error) throw ServiceError.validationFailed(error.details[0].message);
  const input = value as ProviderInput;
  try {
    input.baseUrl = normalizeBaseUrl(input.baseUrl);
    if (!input.movieTemplate && !input.tvTemplate && !input.animeTemplate && !input.animeDubTemplate) throw new Error("Provide a movie, TV or dedicated anime template");
    if (input.movieTemplate) validateTemplate(input.movieTemplate, "movie", input.baseUrl);
    if (input.tvTemplate) validateTemplate(input.tvTemplate, "tv", input.baseUrl);
    for (const template of [input.animeTemplate, input.animeDubTemplate]) if (template) validateAnimeTemplate(template, input.animeIdType, input.animeNumbering, input.baseUrl);
    if (input.animeSubtitleTemplate) {
      if (input.playbackMode === "embed" || !(input.animeTemplate || input.animeDubTemplate)) throw new Error("Anime subtitle templates require a dedicated direct anime source");
      validateAnimeTemplate(input.animeSubtitleTemplate, input.animeIdType, input.animeNumbering, input.baseUrl, true);
    }
    if (input.subtitleTemplate) {
      if (input.playbackMode === "embed" || !input.subtitleTemplate.includes("{language}")) throw new Error("Subtitle templates require direct playback and {language}");
      validateTemplate(input.subtitleTemplate.replaceAll("{language}", "en"), input.subtitleTemplate.includes("{episode}") ? "tv" : "movie", input.baseUrl);
    }
    if (input.isDefault && !input.enabled) throw new Error("The default provider must be enabled");
    if (input.iframeRefusal && input.playbackMode !== "embed") throw new Error("Embedding refusals apply to iframe sources");
    if (input.iframeRefusal) input.isDefault = false;
    if (input.isDefault && !input.movieTemplate && !input.tvTemplate) throw new Error("Anime-only sources use the preferred anime source setting");
    if (input.iframeProfile === "compatibility") {
      if (input.playbackMode !== "embed") throw new Error("Iframe compatibility is only available for HTTPS embeds");
      if ((!input.iframePermissions.length && !input.iframeSendOrigin) || !input.iframeDocumentation) throw new Error("Choose the required iframe options and record the provider's embedding documentation or reason");
      if (input.iframePermissions.includes("allow-storage-access-by-user-activation") && !input.iframePermissions.includes("allow-same-origin")) throw new Error("User-initiated storage access requires Provider origin and storage");
    } else if (input.iframePermissions.length || input.iframeSendOrigin || input.iframeDocumentation) {
      throw new Error("Strict mode uses only the default sandbox permissions");
    }
  } catch (e) { throw ServiceError.validationFailed((e as Error).message); }
  return input;
}
