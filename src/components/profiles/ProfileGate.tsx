"use client";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { getActiveProfile, clearProfile, selectProfile } from "@/lib/activeProfile";
import { type CinemaProfile } from "@/lib/profiles";
import { ProfileLanding } from "./ProfileLanding";

export function ProfileGate({children}:{children:ReactNode}) {
  const path=usePathname();
  const exempt=path==="/login"||path==="/settings"||path==="/profiles";
  const [status,setStatus]=useState<"checking"|"ready"|"choose">("checking");
  useEffect(()=>{
    if(exempt)return;
    const active=getActiveProfile();
    if(!active){setStatus("choose");return;}
    if(status==="ready"||status==="choose")return;
    const controller=new AbortController();
    fetch("/api/profiles",{cache:"no-store",signal:controller.signal}).then(async response=>{
      if(!response.ok)throw Error("Profiles unavailable");
      const data=await response.json() as {profiles:CinemaProfile[]};
      if(controller.signal.aborted)return;
      const match=data.profiles.find(profile=>profile.id===active.id);
      if(match){selectProfile(match);setStatus("ready");}else {clearProfile();setStatus("choose");}
    }).catch(()=>{if(!controller.signal.aborted)setStatus("choose");});
    return ()=>controller.abort();
  },[exempt,status]);
  if(exempt||status==="ready")return children;
  if(status==="choose")return <ProfileLanding/>;
  return <main className="profile-landing grid place-items-center" role="status"><span className="text-zinc-400">Opening Cinema…</span></main>;
}
