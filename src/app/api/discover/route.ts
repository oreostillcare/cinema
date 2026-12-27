import Joi from "joi";
import { routeHandler } from "@/lib/server/routeHandler";
import { discoverCatalog } from "@/lib/server/tmdbService";

const query = Joi.object({
  category: Joi.string().valid("movies", "series", "anime", "airing", "kdrama", "asian", "recent").required(),
  type: Joi.string().valid("movie", "tv").required(), page: Joi.number().integer().min(1).max(500).optional(),
  genre: Joi.number().integer().positive().optional(), year: Joi.number().integer().min(1900).max(2100).optional(),
  language: Joi.string().pattern(/^[a-z]{2}$/).optional(), country: Joi.string().pattern(/^[A-Z]{2}$/).optional(),
  rating: Joi.number().min(0).max(10).optional(), sort: Joi.string().valid("popular", "rating", "recent", "oldest", "az", "votes").optional(),
});

export const GET = routeHandler({ query }, (_, q) => discoverCatalog(String(q.category), q.type as "movie" | "tv", q));
