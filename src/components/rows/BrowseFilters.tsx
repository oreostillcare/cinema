"use client";
import { useEffect,useState,type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getGenresTmdb,type Genre } from "@/api/tmdb";
import { defaultMediaType,type Category } from "@/lib/discovery";
import { catalogSorts } from "@/lib/catalogSort";

const categories=[["movies","Movies"],["series","TV Series"],["anime","Anime"],["kdrama","K-Drama"],["asian","Asian Dramas"]] as const;
export function BrowseFilters(){
  const router=useRouter();
  const [category,setCategory]=useState<Category>("movies");
  const [genre,setGenre]=useState("");
  const [sort,setSort]=useState("popular");
  const [genreList,setGenreList]=useState<{type:string;genres:Genre[]}>({type:"",genres:[]});
  const type=defaultMediaType(category);
  const genres=genreList.type===type?genreList.genres:[];
  useEffect(()=>{
    const controller=new AbortController();
    getGenresTmdb(type,controller.signal).then(data=>{if(!controller.signal.aborted)setGenreList({type,genres:data.genres});}).catch(()=>{});
    return ()=>controller.abort();
  },[type]);
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const params=new URLSearchParams({sort});if(genre)params.set("genre",genre);
    router.push("/discover/"+category+"?"+params.toString());
  }
  return <section className="px-[var(--browse-gutter)] py-5"><form onSubmit={submit} className="grid grid-cols-2 gap-3 rounded-2xl border border-white/10 bg-white/[.035] p-3 sm:flex sm:items-end sm:p-4">
    <label className="text-xs text-zinc-400 sm:flex-1">Browse<select className="cinema-input mt-1" value={category} onChange={e=>{setCategory(e.target.value as Category);setGenre("");}}>{categories.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label className="text-xs text-zinc-400 sm:flex-1">Genre<select className="cinema-input mt-1" value={genre} onChange={e=>setGenre(e.target.value)}><option value="">All genres</option>{genres.filter(g=>category!=="anime"||g.id!==16).map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
    <label className="text-xs text-zinc-400 sm:flex-1">Sort by<select className="cinema-input mt-1" value={sort} onChange={e=>setSort(e.target.value)}>{catalogSorts.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <button type="submit" className="cinema-primary self-end">Browse titles</button>
  </form></section>;
}
