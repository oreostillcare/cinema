import Joi from "joi";
import { TMDB_PAGE_LIMIT } from "../../catalogLists";

const page = Joi.number().integer().min(1).max(TMDB_PAGE_LIMIT).optional();

export const tmdbSearchQuerySchema = Joi.object({
  q: Joi.string().trim().min(1).max(120).required(),
  type: Joi.string().valid("multi", "movie", "tv").optional(),
  page,
}).unknown(false);

export const tmdbTrendingQuerySchema = Joi.object({
  type: Joi.string().valid("all", "movie", "tv").optional(),
  window: Joi.string().valid("day", "week").optional(),
  page,
}).unknown(false);

export const tmdbListQuerySchema = Joi.object({ page }).unknown(false);

export const tmdbIdParamsSchema = Joi.object({
  tmdbId: Joi.number().integer().positive().required(),
}).unknown(false);

export const tmdbTypeParamsSchema = Joi.object({
  type: Joi.string().valid("movie", "tv").required(),
}).unknown(false);

export const tmdbRecommendationsParamsSchema = Joi.object({
  type: Joi.string().valid("movie", "tv").required(),
  tmdbId: Joi.number().integer().positive().required(),
}).unknown(false);

export const tvSeasonParamsSchema = Joi.object({
  tmdbId: Joi.number().integer().positive().required(),
  season: Joi.number().integer().positive().required(),
}).unknown(false);

export const tmdbDiscoverParamsSchema = Joi.object({
  type: Joi.string().valid("movie", "tv").required(),
  genreId: Joi.number().integer().positive().required(),
}).unknown(false);

export const tmdbPersonParamsSchema = Joi.object({
  personId: Joi.number().integer().positive().required(),
}).unknown(false);
