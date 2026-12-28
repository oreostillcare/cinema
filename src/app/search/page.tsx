"use client";

import { Suspense,useEffect,useState } from "react";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { PosterGrid } from "@/components/cards/PosterGrid";
import { SearchIcon } from "@/components/ui/Icons";
import useDebounce from "@/hooks/useDebounce";
import type { CatalogPageResponse, SearchResult } from "@/api/tmdb";
import { searchCategories,searchSorts,availableGenres,browseRequests,titleRequests,matchesTitle,sortTitles,uniqueTitles,type SearchCategory,type SearchSort,type SearchRequest } from "@/lib/searchBrowse";

type Filters={query:string;category:SearchCategory;genre:string;year:string;sort:SearchSort};
function Results({query,category,genre,year,sort}:Filters) {
  const titleSearch=query.length>=2;
  const [queue,setQueue]=useState<SearchRequest[]>(()=>titleSearch?titleRequests(query,category):browseRequests(category,genre,year,sort));
  const [items,setItems]=useState<SearchResult[]>([]);
  const [next,setNext]=useState<SearchRequest[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    void (async()=>{
      try{
        const responses=await Promise.all(queue.map(async request=>{
          const response=await fetch(request.path+"&page="+request.page,{signal:controller.signal});
          if(!response.ok)throw new Error("Catalog unavailable");
          const data=await response.json() as CatalogPageResponse;
          return {request,data};
        }));
        if(controller.signal.aborted)return;
        setItems(previous=>uniqueTitles([...previous,...responses.flatMap(({data})=>data.results??[])]));
        setNext(responses.flatMap(({request,data})=>data.nextPage?[{...request,page:data.nextPage}]:[]));
        setError("");
      }catch{
        if(!controller.signal.aborted)setError("Could not load titles. Please try again.");
      }finally{
        if(!controller.signal.aborted)setLoading(false);
      }
    })();
    return ()=>controller.abort();
  },[queue]);
  const matching=titleSearch?items.filter(item=>matchesTitle(item,category,genre,year)):items;
  const results=sortTitles(matching,sort,titleSearch);
  const label=titleSearch?"Search results":category==="all"?"Discover titles":searchCategories.find(item=>item[0]===category)?.[1];
  function load(requests:SearchRequest[]){setError("");setLoading(true);setQueue([...requests]);}
  return <section aria-label={label} aria-busy={loading}>
    <div className="cinema-search-results-heading"><h2>{label}</h2>{titleSearch&&results.length>0&&<span>{results.length} loaded</span>}</div>
    {results.length>0&&<PosterGrid items={results}/>}
    {loading&&<p role="status" className="cinema-search-status">Loading titles…</p>}
    {error&&<div role="alert" className="cinema-search-status"><p>{error}</p><button className="cinema-search-action" onClick={()=>load(queue)}>Retry</button></div>}
    {!loading&&!error&&results.length===0&&<p role="status" className="cinema-search-status">{next.length?"No matches in the titles loaded so far. Load more or adjust the filters.":"No titles match these filters. Try a different genre, year or title."}</p>}
    {!loading&&!error&&next.length>0&&<div className="cinema-search-more"><button className="cinema-search-action" onClick={()=>load(next)}>Load more</button></div>}
  </section>;
}

function SearchContent() {
  const params=useSearchParams();
  const initial=(params.get("q")??"").slice(0,120);
  const format=params.get("type");
  const initialCategory:SearchCategory=format==="movie"?"movies":format==="tv"?"series":"all";
  const [q,setQ]=useState(initial);
  const [category,setCategory]=useState<SearchCategory>(initialCategory);
  const [genre,setGenre]=useState("");
  const [year,setYear]=useState("");
  const [sort,setSort]=useState<SearchSort>("popular");
  useEffect(()=>{setQ(initial);setCategory(initialCategory);setGenre("");},[initial,initialCategory]);
  const query=useDebounce(q.trim(),350);
  const options=availableGenres(category);
  const effectiveGenre=options.some(option=>option.label===genre)?genre:"";
  const filters:Filters={query,category,genre:effectiveGenre,year,sort};
  const currentYear=new Date().getFullYear();
  function chooseCategory(value:SearchCategory){setCategory(value);if(!availableGenres(value).some(g=>g.label===genre))setGenre("");}
  return <><Navbar/><main className="cinema-content cinema-search">
    <h1 className="cinema-search-title">Search &amp; Explore</h1>
    <div className="cinema-search-field"><SearchIcon size={20}/><input type="search" aria-label="Search titles" value={q} onChange={e=>setQ(e.target.value)} maxLength={120} placeholder="Search movies, series, anime…"/>{q&&<button type="button" onClick={()=>setQ("")} aria-label="Clear search">×</button>}</div>
    <div className="cinema-search-tabs" role="group" aria-label="Content type">{searchCategories.map(([value,label])=><button key={value} type="button" aria-pressed={category===value} onClick={()=>chooseCategory(value)}>{label}</button>)}</div>
    <div className="cinema-search-filters">
      <label>Genre<select className="cinema-input" value={effectiveGenre} onChange={e=>setGenre(e.target.value)}><option value="">All genres</option>{options.map(g=><option key={g.label} value={g.label}>{g.label}</option>)}</select></label>
      <label>Release year<select className="cinema-input" value={year} onChange={e=>setYear(e.target.value)}><option value="">Any year</option>{Array.from({length:currentYear-1899},(_,i)=>currentYear-i).map(y=><option key={y} value={y}>{y}</option>)}</select></label>
      <label>Sort by<select className="cinema-input" value={sort} onChange={e=>setSort(e.target.value as SearchSort)}>{searchSorts.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      {(genre||year||sort!=="popular")&&<button type="button" className="cinema-search-reset" onClick={()=>{setGenre("");setYear("");setSort("popular");}}>Reset filters</button>}
    </div>
    {q.trim().length===1&&<p className="text-sm text-zinc-400 mb-4">Type one more character to search by title.</p>}
    <Results key={JSON.stringify(filters)} {...filters}/>
  </main></>;
}
export default function SearchPage(){return <Suspense fallback={<main className="cinema-content" role="status">Loading search…</main>}><SearchContent/></Suspense>;}
