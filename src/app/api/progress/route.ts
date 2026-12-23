import Joi from "joi";
import { getDatabase } from "@/lib/server/db/connection";
import { routeHandler } from "@/lib/server/routeHandler";
import { readBody } from "@/lib/server/providers/http";
import { requireSameOrigin } from "@/lib/server/requireSameOrigin";
import ServiceError from "@/lib/server/ServiceError";

const identity = { type: Joi.string().valid("movie", "tv").required(), id: Joi.number().integer().positive().required(), season: Joi.number().integer().min(0).required(), episode: Joi.number().integer().min(0).required() };
const progress = Joi.object({ ...identity, position: Joi.number().min(0).max(86400).required(), duration: Joi.number().min(0).max(86400).required(), watched: Joi.boolean().required() });

export const GET = routeHandler({}, (_, __, user) => ({ results: getDatabase().prepare(`SELECT media_type AS type, tmdb_id AS id, season, episode, position, duration, watched
  FROM playback_progress WHERE user_id=? ORDER BY updated_at DESC`).all(user.id) }));

export function PUT(request: Request, context: { params: Promise<Record<string, string>> }) {
  return routeHandler({}, async (_, __, user) => {
    requireSameOrigin(request);
    const { error, value } = progress.validate(await readBody(request));
    if (error || value.position > value.duration || (!value.watched && value.duration === 0) || (value.type === "movie" ? value.season !== 0 || value.episode !== 0 : value.season < 1 || value.episode < 1)) throw ServiceError.validationFailed("Invalid playback progress.");
    getDatabase().prepare(`INSERT INTO playback_progress VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,media_type,tmdb_id,season,episode)
      DO UPDATE SET position=CASE WHEN excluded.duration>0 THEN excluded.position ELSE position END,duration=CASE WHEN excluded.duration>0 THEN excluded.duration ELSE duration END,watched=MAX(watched,excluded.watched),updated_at=excluded.updated_at`)
      .run(user.id, value.type, value.id, value.season, value.episode, value.position, value.duration, Number(value.watched), Date.now());
    return { ok: true };
  })(request, context);
}
