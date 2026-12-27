export const catalogSorts = [
  ["popular","Popularity"],["rating","Highest rated"],["recent","Newest"],["oldest","Oldest"],["az","A–Z"],["votes","Most voted"],
] as const;
export function tmdbSort(type:"movie"|"tv",sort:unknown) {
  const date=type==="movie"?"primary_release_date":"first_air_date";
  switch(sort){case "rating":return "vote_average.desc";case "recent":return date+".desc";case "oldest":return date+".asc";case "az":return (type==="movie"?"title":"name")+".asc";case "votes":return "vote_count.desc";default:return "popularity.desc";}
}
