import Link from "next/link";

const PROFILE_BASE = "https://image.tmdb.org/t/p/w185";

type Actor = {
  id: number;
  name: string;
  character?: string;
  profile_path?: string | null;
};

export function ActorCard({ actor }: { actor: Actor }) {
  const img = actor.profile_path ? `${PROFILE_BASE}${actor.profile_path}` : null;

  return (
    <Link scroll={false} prefetch={false}
      href={`/actor/${actor.id}`}
      className="group flex min-h-full min-w-0 flex-col items-center gap-2.5 rounded-xl px-2 py-3 text-center transition-colors hover:bg-white/[0.045] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
    >
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-zinc-800 ring-1 ring-white/15 transition-shadow group-hover:ring-white/40 sm:h-20 sm:w-20">
        {img ? (
          <img src={img} alt="" className="h-full w-full object-cover object-[center_30%]" loading="lazy" decoding="async" />
        ) : (
          <div className="grid h-full place-items-center text-lg font-semibold text-zinc-400" aria-hidden="true">{actor.name.slice(0, 1)}</div>
        )}
      </div>
      <div className="min-w-0">
        <div className="line-clamp-2 text-sm leading-snug font-semibold text-white" title={actor.name}>{actor.name}</div>
        {actor.character && (
          <div className="mt-0.5 line-clamp-2 text-xs text-zinc-400" title={actor.character}>{actor.character}</div>
        )}
      </div>
    </Link>
  );
}
