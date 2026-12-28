"use client";
import { useEffect,useMemo,useRef,useState } from "react";
import Link from "next/link";
import { AIRING_CACHE_MS,airingTitle,selectAiring,type AiringResponse,type AiringEpisode } from "@/lib/airing";

const dateFormat=new Intl.DateTimeFormat("en-PH",{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
function AiringCard({item,now}:{item:AiringEpisode;now:number}){
  const title=airingTitle(item);
  return <Link prefetch={false} href={"/search?type=tv&q="+encodeURIComponent(title)} className="cinema-poster w-full shrink-0" title={"Search Cinema for "+title}>
    <div className="cinema-poster-art relative">
      {item.media.coverImage?.large&&<img src={item.media.coverImage.large} alt="" width={160} height={240} loading="lazy" decoding="async"/>}
      <span className="absolute bottom-2 left-2 rounded-md bg-black/80 px-2 py-1 text-xs font-semibold text-white">Ep. {item.episode}</span>
    </div>
    <p className="mt-2 line-clamp-2 text-sm font-medium">{title}</p>
    <p className={"mt-1 text-xs "+(item.airingAt<=now?"text-emerald-300":"text-violet-300")}>{item.airingAt<=now?"Aired":"Airs"} · {dateFormat.format(item.airingAt*1000)}</p>
    <p className="mt-1 text-xs text-zinc-500">{item.media.seasonYear??""}{item.media.averageScore?" · "+(item.media.averageScore/10).toFixed(1)+" ★":""}</p>
  </Link>;
}
export function AnimeSchedule({full=false}:{full?:boolean}){
  const [data,setData]=useState<AiringResponse|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false);
  const [near,setNear]=useState(full),[now,setNow]=useState(()=>Math.floor(Date.now()/1000));
  const [period,setPeriod]=useState("next"),[genre,setGenre]=useState(""),[sort,setSort]=useState("soon"),[search,setSearch]=useState(""),[rating,setRating]=useState(""),[year,setYear]=useState("");
  const [attempt,setAttempt]=useState(0);
  const section=useRef<HTMLElement>(null);
  const controller=useRef<AbortController|null>(null);
  const last=useRef(0);
  const lastAttempt=useRef(0);
  useEffect(()=>{
    if(full||!section.current)return;
    if(!("IntersectionObserver" in window)){setNear(true);return;}
    const observer=new IntersectionObserver(entries=>setNear(!!entries[0]?.isIntersecting),{rootMargin:"240px"});
    observer.observe(section.current);
    return ()=>observer.disconnect();
  },[full]);
  useEffect(()=>{
    if(!near)return;
    const refresh=(manual=false)=>{
      if(document.visibilityState!=="visible")return;
      setNow(Math.floor(Date.now()/1000));
      if(!manual&&Date.now()-last.current<AIRING_CACHE_MS)return;
      controller.current?.abort();
      const current=new AbortController();controller.current=current;setLoading(true);setError("");
      fetch("/api/anilist"+(manual?"?refresh=1":""),{signal:current.signal,cache:"no-store"}).then(async response=>{
        if(!response.ok)throw Error("Airing schedule unavailable. Try again.");
        return response.json() as Promise<AiringResponse>;
      }).then(result=>{if(!current.signal.aborted){setData(result);last.current=Date.now();}}).catch(e=>{if(!current.signal.aborted)setError(e.message);}).finally(()=>{if(!current.signal.aborted)setLoading(false);});
    };
    const manual=attempt!==lastAttempt.current;lastAttempt.current=attempt;
    refresh(manual);
    const update=()=>refresh();
    const timer=window.setInterval(update,60_000);
    document.addEventListener("visibilitychange",update);
    return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",update);controller.current?.abort();};
  },[near,attempt]);
  const items=data?.results??[];
  const genres=useMemo(()=>[...new Set(items.flatMap(item=>item.media.genres))].sort(),[items]);
  const years=useMemo(()=>[...new Set(items.flatMap(item=>item.media.seasonYear?[item.media.seasonYear]:[]))].sort((a,b)=>b-a),[items]);
  const filtered=selectAiring(items,{now,period,genre,query:search.trim(),rating:Number(rating),year:Number(year),sort});
  const visible=full?filtered:filtered.slice(0,12);
  return <section ref={section} className={full?"mt-3":"px-[var(--browse-gutter)] py-5"}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">{full?"Episode schedule":"Currently Airing Anime"}</h2><p className="mt-1 text-xs text-zinc-400">{data?.updatedAt?"Updated "+dateFormat.format(data.updatedAt)+(data.stale?" · cached":""):"AniList · scheduled episode releases"}</p></div>
      <div className="flex items-center gap-3"><button type="button" className="cinema-secondary text-xs" disabled={loading} onClick={()=>setAttempt(v=>v+1)}>{loading?"Refreshing…":"Refresh"}</button>{!full&&<Link href="/discover/airing" className="text-xs text-violet-300">Full schedule ›</Link>}</div></div>
    {full&&<div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
      <label className="text-xs text-zinc-400">Release window<select className="cinema-input mt-1" value={period} onChange={e=>{setPeriod(e.target.value);setSort(e.target.value==="past"?"latest":"soon");}}><option value="next">Next 7 days</option><option value="past">Last 48 hours</option><option value="all">All scheduled</option></select></label>
      <label className="text-xs text-zinc-400">Genre<select className="cinema-input mt-1" value={genre} onChange={e=>setGenre(e.target.value)}><option value="">All genres</option>{genres.map(g=><option key={g}>{g}</option>)}</select></label>
      <label className="text-xs text-zinc-400">Sort by<select className="cinema-input mt-1" value={sort} onChange={e=>setSort(e.target.value)}><option value="soon">Soonest airing</option><option value="latest">Latest airing</option><option value="rating">Highest rated</option><option value="popular">Popularity</option><option value="az">A–Z</option></select></label>
      <label className="text-xs text-zinc-400">Release year<select className="cinema-input mt-1" value={year} onChange={e=>setYear(e.target.value)}><option value="">Any year</option>{years.map(y=><option key={y}>{y}</option>)}</select></label>
      <label className="text-xs text-zinc-400">Minimum rating<select className="cinema-input mt-1" value={rating} onChange={e=>setRating(e.target.value)}><option value="">Any rating</option>{[5,6,7,8,9].map(r=><option value={r} key={r}>{r}+</option>)}</select></label>
      <label className="text-xs text-zinc-400">Find anime<input className="cinema-input mt-1" value={search} onChange={e=>setSearch(e.target.value)} type="search" placeholder="Search title"/></label>
    </div>}
    {error&&<p role="alert" className="text-sm text-rose-300">{error}{data?" Showing the last loaded schedule.":""}</p>}
    {data?.stale&&<p className="text-sm text-amber-300">AniList is unavailable; showing the last successful schedule.</p>}
    {data?.partial&&full&&<p className="mb-3 text-xs text-zinc-400">Showing up to 200 schedule entries; the feed may be incomplete.</p>}
    {visible.length?<div className={full?"cinema-grid":"flex gap-4 overflow-x-auto pb-3"}>{visible.map(item=><div key={item.id} className={full?"min-w-0":"w-36 shrink-0 sm:w-40"}><AiringCard item={item} now={now}/></div>)}</div>:<p className="text-sm text-zinc-400">{loading||!near?"Loading scheduled episodes…":data?"No episodes match this window or filters.":error?"":"No schedule loaded yet."}</p>}
    {full&&<p className="mt-5 text-xs text-zinc-400">Times are local. Tap an anime to find it in Cinema. Airing dates are metadata, not a guarantee of streaming availability.</p>}
  </section>;
}
