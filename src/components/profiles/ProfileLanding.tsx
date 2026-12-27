"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Brand } from "../layout/Brand";
import { avatarColors, DEFAULT_PROFILE, type Avatar, type CinemaProfile } from "@/lib/profiles";
import { selectProfile } from "@/lib/activeProfile";

import { ProfileAvatar } from "./ProfileAvatar";
export function ProfileLanding() {
  const [profiles,setProfiles]=useState<CinemaProfile[]>([]);
  const [admin,setAdmin]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [managing,setManaging]=useState(false);
  const [editing,setEditing]=useState<CinemaProfile|null>(null);
  const [name,setName]=useState("");
  const [avatar,setAvatar]=useState<Avatar>("iris");
  const [busy,setBusy]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    Promise.all([
      fetch("/api/profiles",{signal:controller.signal,cache:"no-store"}).then(async response=>{if(!response.ok)throw Error("Could not load profiles.");return response.json();}),
      fetch("/api/auth",{signal:controller.signal,cache:"no-store"}).then(async r=>r.ok?r.json():null).catch(()=>null),
    ]).then(([data,account])=>{if(controller.signal.aborted)return;setProfiles(data.profiles);setAdmin(account?.user?.role==="admin");setError("");}).catch(()=>{if(!controller.signal.aborted)setError("Could not load profiles. Check your connection and retry.");}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[attempt]);
  function choose(profile:CinemaProfile) {
    try {
      selectProfile(profile);
      // Fully remount so old player cleanup/caches never write into a new profile.
      window.location.replace(window.location.pathname==="/profiles"?"/":window.location.href);
    } catch {setError("Browser session storage is unavailable. Enable site storage to select a profile.");}
  }
  function edit(profile:CinemaProfile|null) {
    setEditing(profile);setName(profile?.name??"");setAvatar(profile?.avatar??"iris");setError("");
  }
  async function request(method:string,body:unknown) {
    if(busy)return;
    setBusy(true);setError("");
    try {
      const r=await fetch("/api/profiles",{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const data=await r.json();
      if(!r.ok)throw Error(data.error??"Profile could not be saved.");
      setProfiles(data.profiles);edit(null);
    } catch(e) {setError(e instanceof Error?e.message:"Profile could not be saved.");}
    finally {setBusy(false);}
  }
  function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();void request(editing?"PATCH":"POST",{...(editing?{id:editing.id}:{}),name,avatar});
  }
  return <main className="profile-landing">
    <header className="profile-landing-header"><Brand markClassName="!h-11 !w-11" wordmarkClassName="!text-xl" /></header>
    <section className="profile-landing-content">
      <h1>{managing?"Manage profiles":"Choose a profile"}</h1>
      <p className="profile-landing-subtitle">{managing?"Add or edit profiles for your household.":"Your watchlist and viewing history stay with your profile on this device."}</p>
      {loading?<p role="status" className="text-zinc-400">Loading profiles…</p>:<div className="profile-grid">
        {profiles.map(profile=><button key={profile.id} type="button" className="profile-tile" onClick={()=>managing?edit(profile):choose(profile)} disabled={busy} aria-label={managing?"Edit "+profile.name:"Watch as "+profile.name}>
          <ProfileAvatar profile={profile}/><span className="profile-name">{profile.name}</span>{managing&&<span className="text-xs text-zinc-400">Edit</span>}
        </button>)}
        {admin&&managing&&profiles.length<12&&<button type="button" className="profile-tile" onClick={()=>edit(null)}><span className="profile-avatar profile-add">+</span><span className="profile-name">Add profile</span></button>}
      </div>}
      {admin&&managing&&<form className="profile-form" onSubmit={save}>
        <h2 className="text-lg font-semibold">{editing?"Edit "+editing.name:"New profile"}</h2>
        <label className="text-sm text-zinc-300">Profile name<input name="name" className="cinema-input mt-2" required maxLength={24} value={name} onChange={e=>setName(e.target.value)} placeholder="Name"/></label>
        <fieldset><legend className="mb-2 text-sm text-zinc-300">Avatar color</legend><div className="flex flex-wrap gap-3">{(Object.keys(avatarColors) as Avatar[]).map(color=><button key={color} type="button" className="profile-color" style={{backgroundColor:avatarColors[color]}} aria-label={color} aria-pressed={avatar===color} onClick={()=>setAvatar(color)}/>)}</div></fieldset>
        <div className="flex flex-wrap gap-3"><button className="cinema-primary" type="submit" disabled={busy||!name.trim()||(!editing&&profiles.length>=12)}>{editing?"Save":"Create profile"}</button>{editing&&<button type="button" className="cinema-secondary" onClick={()=>edit(null)}>Cancel</button>}{editing&&editing.id!==DEFAULT_PROFILE&&<button type="button" className="cinema-secondary text-rose-300" disabled={busy} onClick={()=>{if(window.confirm("Remove this profile from the shared list? Its browser-local history is not deleted."))void request("DELETE",{id:editing.id});}}>Remove profile</button>}</div>
      </form>}
      {error&&<div role="alert" className="mt-5 text-sm text-rose-300">{error}{!profiles.length&&<button className="cinema-secondary ml-3" onClick={()=>{setLoading(true);setAttempt(v=>v+1);}}>Retry</button>}</div>}
      {admin&&!loading&&<button type="button" className="profile-manage" onClick={()=>{setManaging(v=>!v);edit(null);}}>{managing?"Done":"Manage profiles"}</button>}
    </section>
    <footer className="profile-footer"><span>Private library</span><div className="flex flex-wrap items-center gap-4">{admin?<Link className="profile-admin" href="/settings">Administrator settings</Link>:<Link className="profile-admin" href="/login?return=profiles">Administrator sign in</Link>}</div></footer>
  </main>;
}
