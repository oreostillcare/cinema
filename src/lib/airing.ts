export type AiringEpisode = {
  id:number; episode:number; airingAt:number;
  media:{id:number; type?:string; isAdult?:boolean; title:{english:string|null;romaji:string}; coverImage:{large:string|null}; averageScore:number|null; popularity:number|null; genres:string[]; seasonYear:number|null};
};
export type AiringResponse={results:AiringEpisode[];updatedAt:number;stale:boolean;partial:boolean};
export const AIRING_CACHE_MS=10*60_000;
export const AIRING_REFRESH_MIN_MS=2*60_000;
export function airingTitle(item:AiringEpisode){return item.media.title.english||item.media.title.romaji;}
export function validAiring(item:AiringEpisode,from:number,to:number){
  return !!item&&Number.isSafeInteger(item.id)&&Number.isSafeInteger(item.episode)&&item.episode>0&&Number.isSafeInteger(item.airingAt)&&item.airingAt>=from&&item.airingAt<=to&&item.media?.type==="ANIME"&&item.media.isAdult===false&&Number.isSafeInteger(item.media.id)&&typeof item.media.title?.romaji==="string"&&Array.isArray(item.media.genres);
}
export function selectAiring(items:AiringEpisode[],filters:{now:number;period:string;genre:string;query:string;rating:number;year:number;sort:string}){
  const now=filters.now;
  const selected=items.filter(item=>(filters.period==="all"||(filters.period==="past"?item.airingAt<=now:item.airingAt>now))&&(!filters.genre||item.media.genres.includes(filters.genre))&&(!filters.year||item.media.seasonYear===filters.year)&&(!filters.rating||(item.media.averageScore??0)>=filters.rating*10)&&(!filters.query||[airingTitle(item),item.media.title.romaji].some(s=>s.toLowerCase().includes(filters.query.toLowerCase()))));
  return selected.sort((a,b)=>filters.sort==="rating"?(b.media.averageScore??0)-(a.media.averageScore??0)||a.airingAt-b.airingAt:filters.sort==="popular"?(b.media.popularity??0)-(a.media.popularity??0)||a.airingAt-b.airingAt:filters.sort==="az"?airingTitle(a).localeCompare(airingTitle(b)):filters.sort==="latest"?b.airingAt-a.airingAt:a.airingAt-b.airingAt);
}
