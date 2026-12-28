import { avatarColors,type CinemaProfile } from "@/lib/profiles";

export function ProfileAvatar({profile,small=false}: {profile:CinemaProfile;small?:boolean}) {
  return <span aria-hidden="true" className={small?"profile-avatar profile-avatar-small":"profile-avatar"} style={{backgroundColor:avatarColors[profile.avatar]}}><img src="/profile-person.png" alt="" width={160} height={160} draggable={false}/></span>;
}
