"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { SearchResult } from "@/api/tmdb";
import { playerHref } from "@/lib/playerNavigation";
import { localLibrary, localProgress, saveLocalProgress, subscribeActivity, type Progress } from "@/lib/browserActivity";
export type { Progress } from "@/lib/browserActivity";
type Item = {title: SearchResult; progress: Progress};
function WatchRow({title,items,finished=false}: {title: string; items: Item[]; finished?: boolean}) {
  if (finished && !items.length) return null;
  return <section className="px-[var(--browse-gutter)] py-5"><h2 className="mb-4 text-xl font-semibold">{title}</h2>
    {!items.length ? <p className="text-sm text-zinc-400">Start watching to see your titles here.</p> : <div className="flex gap-4 overflow-x-auto pb-2">{items.map(({title:item,progress:p}) => <div key={`${p.type}:${p.id}:${p.season}:${p.episode}`} className="w-[min(68vw,280px)] shrink-0">
      <Link prefetch={false} href={playerHref(p.type,p.id,p.season,p.episode)} className="group block rounded-xl">
        <div className="relative aspect-video overflow-hidden rounded-xl bg-zinc-900">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {(item.backdrop || item.poster) && <img src={item.backdrop || item.poster!} alt="" width={480} height={270} loading="lazy" className="h-full w-full object-cover" />}
          {p.watched ? <span className="absolute bottom-2 right-2 rounded-md bg-black/80 px-2 py-1 text-xs text-emerald-300">Finished ✓</span> : p.duration > 0 && p.mode === "direct" ? <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-white/30"><div className="h-full bg-violet-400" style={{width:`${Math.min(100,p.position/p.duration*100)}%`}} /></div> : null}
        </div>
        <p className="mt-2 truncate text-sm font-medium group-hover:text-violet-300">{item.title}</p>
        <p className="text-xs text-zinc-400">{p.type === "tv" && `S${p.season} E${p.episode} · `}{p.watched ? "Finished" : p.mode === "embed" ? "Opened · resume episode" : p.duration > 0 ? `${Math.max(0,Math.ceil((p.duration-p.position)/60))} min left` : "Started"}</p>
      </Link>
      {!p.watched && p.mode === "embed" && <button type="button" className="mt-1 text-xs text-zinc-400 underline hover:text-white" onClick={()=>saveLocalProgress({...p,watched:true})}>Mark finished</button>}
    </div>)}</div>}
  </section>;
}
export function ContinueWatching() {
  const [items,setItems] = useState<Item[]>([]);
  useEffect(()=>{
    const refresh=()=>{const titles=new Map(localLibrary("history").map(title=>[`${title.type}:${title.id}`,title]));setItems(localProgress().flatMap(progress=>{const title=titles.get(`${progress.type}:${progress.id}`);return title ? [{title,progress}]:[];}));};
    refresh(); return subscribeActivity(refresh);
  },[]);
  return <><WatchRow title="Continue Watching" items={items.filter(i=>!i.progress.watched).slice(0,12)}/><WatchRow title="Recently Watched" items={items.filter(i=>i.progress.watched).slice(0,12)} finished /></>;
}
