import { type SearchResult } from "../../api/tmdb";
import { LiveRating } from "../ui/LiveRating";

export type MediaCardVariant = "poster" | "backdrop" | "cinematic";

export const mediaCardSizes = {
  poster: { width: "w-[clamp(8.25rem,15vw,12rem)]", aspect: "aspect-[2/3]" },
  backdrop: { width: "w-[260px] sm:w-[320px]", aspect: "aspect-video" },
  cinematic: { width: "w-[82vw] sm:w-[42vw] lg:w-[clamp(25rem,29vw,36rem)]", aspect: "aspect-video" },
} satisfies Record<MediaCardVariant, { width: string; aspect: string }>;

const rankColors: Partial<Record<number, string>> = {
  1: "from-[#fff0a8] to-[#c48629]",
  2: "from-[#f3f7ff] to-[#8b9aaa]",
  3: "from-[#f8cf9e] to-[#ad6a39]",
};

export function MediaCard({ item, onClick, rank, variant = "poster", imageLoading = "lazy" }: {
  item: SearchResult;
  onClick: () => void;
  rank?: number;
  variant?: MediaCardVariant;
  imageLoading?: "eager" | "lazy";
}) {
  const cinematic = variant === "cinematic";
  const imageSrc = variant === "poster" ? item.poster : item.backdrop ?? item.poster;
  const { width, aspect } = mediaCardSizes[variant];
  const rankColor = rank === undefined ? undefined : rankColors[rank];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex-shrink-0 group/card text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white ${width} ${cinematic ? "overflow-hidden rounded-xl border border-white/15 bg-zinc-900" : "rounded-xl"}`}
    >
      <div className={`relative overflow-hidden ${aspect} ${cinematic ? "" : "rounded-xl ring-1 ring-white/10 group-hover/card:ring-white/30 motion-safe:transition-transform duration-200 motion-safe:group-hover/card:scale-[1.02]"}`}>
        <div aria-hidden="true" className="grid h-full place-items-center bg-white/5 p-2 text-center text-xs text-zinc-400">{item.title}</div>
        {imageSrc ? (
          <img
            src={imageSrc}
            alt=""
            width={variant === "poster" ? 500 : 1280}
            height={variant === "poster" ? 750 : 720}
            srcSet={variant === "poster" && imageSrc.includes("image.tmdb.org/t/p/w500/") ? `${imageSrc.replace("/w500/", "/w342/")} 342w, ${imageSrc} 500w` : undefined}
            sizes={variant === "poster" ? "(max-width: 640px) 140px, 192px" : undefined}
            onError={event => { event.currentTarget.hidden = true; }}
            className={`absolute inset-0 h-full w-full object-cover ${cinematic ? "motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover/card:scale-[1.035]" : ""}`}
            loading={imageLoading}
            decoding="async"
          />
        ) : null}
      </div>
      <div className={cinematic
        ? "absolute inset-0 flex items-end gap-2.5 bg-[linear-gradient(0deg,rgba(0,0,0,0.97),rgba(0,0,0,0.6)_25%,transparent_70%)] p-3.5 sm:p-4 xl:gap-4 xl:p-5"
        : "mt-2.5 px-0.5"}
      >
        {rank !== undefined && (
          <span className={`shrink-0 text-3xl leading-none font-black tracking-tight tabular-nums sm:text-4xl xl:text-5xl ${rankColor ? `bg-linear-to-b bg-clip-text text-transparent forced-colors:bg-none forced-colors:text-[CanvasText] ${rankColor}` : "text-white/80"}`}>
            <span className="sr-only">Rank </span>{rank}
          </span>
        )}
        <div className="min-w-0">
          <div className={cinematic ? "line-clamp-2 text-lg font-bold leading-tight text-white sm:text-xl xl:text-2xl" : "truncate text-sm font-semibold text-white"}>
            {item.title}
          </div>
          <div className={`flex flex-wrap items-center gap-1.5 ${cinematic ? "mt-1 text-xs text-zinc-300" : "mt-0.5 text-[11px] text-zinc-400"}`}>
            {cinematic ? (
              <>
                {item.year && <span>{item.year}</span>}
                <LiveRating item={item} separator={item.year ? "·" : undefined} />
              </>
            ) : (
              <>
                <LiveRating item={item} />
                {item.year && <><span className="text-zinc-600">·</span><span>{item.year}</span></>}
                <span className="text-zinc-600">·</span>
                <span>{item.type === "tv" ? "TV Show" : "Movie"}</span>
              </>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
