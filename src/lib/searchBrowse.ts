import type { MediaType, SearchResult } from "@/api/tmdb";

export const searchCategories = [
  ["all","All"],["movies","Movies"],["series","Series"],["anime","Anime"],["kdrama","K-Drama"],
] as const;
export type SearchCategory = (typeof searchCategories)[number][0];
export const searchSorts = [
  ["popular","Popular / relevant"],["rating","Highest rated"],["recent","Newest"],["oldest","Oldest"],["az","A–Z"],["votes","Most voted"],
] as const;
export type SearchSort = (typeof searchSorts)[number][0];
type Genre = { label: string; movie?: number; tv?: number; movieName?: string; tvName?: string };
const genres: Genre[] = [
  {label:"Action",movie:28,tv:10759,tvName:"Action & Adventure"},
  {label:"Adventure",movie:12,tv:10759,tvName:"Action & Adventure"},
  {label:"Animation",movie:16,tv:16},
  {label:"Comedy",movie:35,tv:35},
  {label:"Crime",movie:80,tv:80},
  {label:"Documentary",movie:99,tv:99},
  {label:"Drama",movie:18,tv:18},
  {label:"Family",movie:10751,tv:10751},
  {label:"Fantasy",movie:14,tv:10765,tvName:"Sci-Fi & Fantasy"},
  {label:"History",movie:36},
  {label:"Horror",movie:27},
  {label:"Kids",tv:10762},
  {label:"Music",movie:10402},
  {label:"Mystery",movie:9648,tv:9648},
  {label:"News",tv:10763},
  {label:"Reality",tv:10764},
  {label:"Romance",movie:10749},
  {label:"Science Fiction",movie:878,tv:10765,tvName:"Sci-Fi & Fantasy"},
  {label:"Soap",tv:10766},
  {label:"Talk",tv:10767},
  {label:"Thriller",movie:53},
  {label:"TV Movie",movie:10770},
  {label:"War",movie:10752,tv:10768,tvName:"War & Politics"},
  {label:"Western",movie:37,tv:37},
];
export function mediaTypes(category: SearchCategory): MediaType[] {
  return category==="movies"?["movie"]:category==="series"||category==="kdrama"?["tv"]:["movie","tv"];
}
export function availableGenres(category: SearchCategory) {
  return genres.filter(g=>mediaTypes(category).some(t=>g[t]!==undefined));
}
export type SearchRequest = {path: string; page: number};
export function browseRequests(category: SearchCategory, genre: string, year: string, sort: SearchSort): SearchRequest[] {
  const match=genres.find(g=>g.label===genre);
  return mediaTypes(category).flatMap(type=>{
    if(match&&!match[type])return [];
    const params=new URLSearchParams({category: category==="all"?(type==="movie"?"movies":"series"):category,type,sort});
    if(match?.[type])params.set("genre",String(match[type]));
    if(year)params.set("year",year);
    return [{path:"/api/discover?"+params.toString(),page:1}];
  });
}
export function titleRequests(query: string, category: SearchCategory): SearchRequest[] {
  const type=category==="movies"?"movie":category==="series"||category==="kdrama"?"tv":"multi";
  return [{path:"/api/tmdb/search?"+new URLSearchParams({q:query,type}).toString(),page:1}];
}
export function matchesTitle(item: SearchResult, category: SearchCategory, genre: string, year: string) {
  if(!mediaTypes(category).includes(item.type)) return false;
  if(category==="anime"&&(!item.genres.includes("Animation")||!(item.originalLanguage==="ja"||item.countries?.includes("JP"))))return false;
  if(category==="kdrama"&&(!item.genres.includes("Drama")||!(item.originalLanguage==="ko"||item.countries?.includes("KR"))))return false;
  if(year&&item.year!==year)return false;
  const g=genres.find(entry=>entry.label===genre);
  return !g||(g[item.type]!==undefined&&item.genres.includes((item.type==="movie"?g.movieName:g.tvName)??g.label));
}
export function sortTitles(items: SearchResult[], sort: SearchSort, titleSearch: boolean) {
  if(sort==="popular"&&titleSearch)return items;
  return [...items].sort((a,b)=>{
    switch(sort){
      case "rating":return (b.vote_average??-1)-(a.vote_average??-1);
      case "votes":return (b.vote_count??0)-(a.vote_count??0);
      case "recent":return Number(b.year??0)-Number(a.year??0);
      case "oldest":return Number(a.year??9999)-Number(b.year??9999);
      case "az":return a.title.localeCompare(b.title);
      default:return (b.popularity??0)-(a.popularity??0);
    }
  });
}
export function uniqueTitles(items: SearchResult[]) {
  return Array.from(new Map(items.map(item=>[item.type+":"+item.id,item])).values());
}
