"use client";

import Link from "next/link";
import { useEffect,useState } from "react";
import { getActiveProfile } from "@/lib/activeProfile";
import { type CinemaProfile } from "@/lib/profiles";
import { ProfileAvatar } from "@/components/profiles/ProfileAvatar";
import { usePathname } from "next/navigation";
import { SearchIcon, SettingsIcon } from "../ui/Icons";
import { Brand } from "./Brand";

const links = [
  { href: "/", label: "Home", icon: "M3 10 12 3l9 7v10h-6v-7H9v7H3Z" },
  { href: "/discover/movies", label: "Movies", icon: "M3 5h18v15H3zM3 9h18M7 5v4m5-4v4m5-4v4" },
  { href: "/discover/series", label: "TV Series", icon: "M3 5h18v13H3zM8 22h8m-4-4v4" },
  { href: "/discover/anime", label: "Anime", icon: "M12 2l2.8 6.5 7.2.6-5.5 4.8 1.7 7.1L12 17.2 5.8 21l1.7-7.1L2 9.1l7.2-.6Z" },
  { href: "/discover/kdrama", label: "K-Drama", icon: "M12 21 3.8 13C-2 7 6 1 12 7c6-6 14 0 8.2 6Z" },
  { href: "/library", label: "Watchlist", icon: "M6 3h12v18l-6-4-6 4z" },
];

export function Navbar({ onSearchOpen }: { onSearchOpen?: () => void; onSettingsOpen?: () => void } = {}) {
  const path = usePathname();
  const [profile,setProfile]=useState<CinemaProfile|null>(null);
  useEffect(()=>{setProfile(getActiveProfile());},[path]);
  return <>
    <header className="cinema-nav">
      <Link href="/" aria-label="Cinema home" className="shrink-0"><Brand /></Link>
      <nav aria-label="Main navigation" className="cinema-desktop-links">
        {links.map(link => <Link key={link.href} href={link.href} aria-current={path === link.href ? "page" : undefined} className="cinema-nav-link">{link.label}</Link>)}
      </nav>
      <div className="flex items-center gap-2">
        {onSearchOpen ? <button onClick={onSearchOpen} className="cinema-icon" aria-label="Search"><SearchIcon size={21} /></button> : <Link href="/search" className="cinema-icon" aria-label="Search"><SearchIcon size={21} /></Link>}
        <Link href="/profiles" className="cinema-icon" aria-label="Switch profile" title={profile?`Switch profile (${profile.name})`:"Choose profile"}>{profile?<ProfileAvatar profile={profile} small/>:<span aria-hidden="true">♙</span>}</Link>
        <Link href="/settings" className="cinema-icon" aria-label="Settings"><SettingsIcon size={21} /></Link>
      </div>
    </header>
    <nav className="cinema-mobile-nav" aria-label="Mobile navigation">
      {links.map(link => <Link key={link.href} href={link.href} aria-current={path === link.href ? "page" : undefined} className="cinema-mobile-link">
        <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"><path d={link.icon} /></svg><span>{link.label === "TV Series" ? "Series" : link.label === "Watchlist" ? "Library" : link.label}</span>
      </Link>)}
    </nav>
  </>;
}
