import { routeHandler } from "@/lib/server/routeHandler";
import ServiceError from "@/lib/server/ServiceError";
import { AIRING_CACHE_MS,AIRING_REFRESH_MIN_MS,validAiring,type AiringResponse,type AiringEpisode } from "@/lib/airing";

const query = `query Schedule($page:Int!,$from:Int!,$to:Int!) {
  Page(page:$page,perPage:50) {
    pageInfo { hasNextPage }
    airingSchedules(airingAt_greater:$from,airingAt_lesser:$to,sort:[TIME]) {
      id episode airingAt
      media { id type isAdult title { english romaji } coverImage { large } averageScore popularity genres seasonYear }
    }
  }
}`;
let cached:AiringResponse|undefined;
let pending:Promise<AiringResponse>|undefined;
let retryAfter=0;
async function loadAiring(refresh:boolean){
  const now=Date.now();
  if(cached&&now-cached.updatedAt<(refresh?AIRING_REFRESH_MIN_MS:AIRING_CACHE_MS))return {...cached,stale:false};
  if(pending)return pending;
  if(now<retryAfter){if(cached)return {...cached,stale:true};throw ServiceError.internalServerError("AniList temporarily unavailable.");}
  pending=(async()=>{
    const seconds=Math.floor(Date.now()/1000),from=seconds-2*86400,to=seconds+7*86400;
    const rows=new Map<number,AiringEpisode>();
    let partial=false;
    for(let page=1;page<=4;page++){
      const response=await fetch("https://graphql.anilist.co",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({query,variables:{page,from,to}}),signal:AbortSignal.timeout(10000),cache:"no-store"});
      if(!response.ok){
        retryAfter=Date.now()+Math.max(60000,Math.min(600000,(Number(response.headers.get("retry-after"))||0)*1000));
        throw Error("AniList unavailable");
      }
      const data=await response.json();
      const schedules=data.data?.Page?.airingSchedules;
      if(!Array.isArray(schedules)||data.errors?.length)throw Error("AniList schedule unavailable");
      for(const row of schedules)if(validAiring(row,from,to))rows.set(row.id,row);
      if(!data.data.Page.pageInfo?.hasNextPage)break;
      if(page===4)partial=true;
    }
    const result={results:[...rows.values()].sort((a,b)=>a.airingAt-b.airingAt),updatedAt:Date.now(),stale:false,partial};
    cached=result;return result;
  })().catch(()=>{
    retryAfter=Math.max(retryAfter,Date.now()+60000);
    if(cached)return {...cached,stale:true};
    throw ServiceError.internalServerError("AniList is temporarily unavailable.");
  }).finally(()=>{pending=undefined;});
  return pending;
}
export const GET=routeHandler({},(_,query)=>loadAiring(query.refresh==="1"));
