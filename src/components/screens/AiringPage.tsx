import Link from "next/link";
import { Navbar } from "../layout/Navbar";
import { Attribution } from "../layout/Attribution";
import { AnimeSchedule } from "../rows/AnimeSchedule";
export function AiringPage(){return <><Navbar/><main className="cinema-content"><div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Currently Airing Anime</h1><Link href="/discover/anime" className="cinema-secondary">All anime</Link></div><AnimeSchedule full/><Attribution/></main></>;}
