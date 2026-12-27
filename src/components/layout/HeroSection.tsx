import { useEffect, useRef, useState } from "react";
import { type SearchResult, getTitleImages } from "../../api/tmdb";
import { getMovieDetails, getTvDetails } from "../../api/details";
import { localPreferences, saveLocalPreferences, subscribeActivity } from "../../lib/browserActivity";
import { useLiveRating } from "../../hooks/useLiveRating";
import { useSlideshow } from "../../hooks/useSlideshow";
import { InfoIcon, PlayIcon } from "../ui/Icons";
import { HeroDetails } from "./HeroDetails";
import heroDetails from "./HeroDetails.module.css";
import styles from "./HeroSection.module.css";

function titleKey(item: SearchResult) {
  return `${item.type}:${item.id}`;
}

export function HeroSection({ items, onPlay, onDetails, rotationSuspended = false }: {
  items: SearchResult[];
  onPlay: (item: SearchResult) => void;
  onDetails: (item: SearchResult) => void;
  rotationSuspended?: boolean;
}) {
  const top10 = items.slice(0, 6);
  const [logos, setLogos] = useState<Record<string, string | null>>({});
  const [seasonCounts, setSeasonCounts] = useState<Record<string, number | null>>({});
  const [detailsFocused, setDetailsFocused] = useState(false);
  const [paused, setPaused] = useState(false);
  const [previewEnabled,setPreviewEnabled] = useState(false);
  const [visible,setVisible] = useState(false);
  const [previewKeys,setPreviewKeys] = useState<Record<string,string|null>>({});
  const [activePreview,setActivePreview] = useState<string|null>(null);
  const heroRef = useRef<HTMLElement>(null);
  const requestedPreviews = useRef(new Set<string>());
  useEffect(()=>{
    const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection=(navigator as Navigator & {connection?: {saveData?: boolean; effectiveType?: string}}).connection;
    const update=()=>setPreviewEnabled(localPreferences().heroPreviews && !motion.matches && !connection?.saveData && !["slow-2g","2g"].includes(connection?.effectiveType ?? ""));
    update(); motion.addEventListener("change",update); const stop=subscribeActivity(update);
    return ()=>{motion.removeEventListener("change",update);stop();};
  },[]);
  useEffect(()=>{
    const node=heroRef.current; if(!node)return;
    let intersecting=false;
    const update=()=>setVisible(intersecting && document.visibilityState==="visible");
    const observer=new IntersectionObserver(entries=>{intersecting=!!entries[0]?.isIntersecting;update();},{threshold:0.35});
    observer.observe(node); document.addEventListener("visibilitychange",update);
    return ()=>{observer.disconnect();document.removeEventListener("visibilitychange",update);};
  },[]);
  const requestedTitles = useRef(new Set<string>());
  const railRef = useRef<HTMLDivElement>(null);
  const { activeIdx, prevIdx, goTo } = useSlideshow(top10.length, paused || detailsFocused || rotationSuspended || !visible, 700, previewEnabled ? 20000 : 10000);
  const active = top10[activeIdx];
  const next = top10[(activeIdx + 1) % top10.length];
  const previous = prevIdx === null ? null : top10[prevIdx];
  const rating = useLiveRating(active?.type, active?.id, active ?? {});

  useEffect(() => {
    for (const item of [active, next]) {
      if (!item) continue;
      const key = titleKey(item);
      if (requestedTitles.current.has(key)) continue;
      requestedTitles.current.add(key);

      getTitleImages(item.type, item.id)
        .then(({ logoUrl }) => setLogos(loaded => ({ ...loaded, [key]: logoUrl })))
        .catch(() => {});

      // Fetch trailer and season metadata for only the current title, below.
    }
  }, [active, next]);

  useEffect(()=>{
    if (!active || !visible) return;
    const key=titleKey(active);
    if (requestedPreviews.current.has(key)) return;
    if (!previewEnabled && active.type!=="tv") return;
    requestedPreviews.current.add(key);
    void (active.type==="tv" ? getTvDetails(active.id) : getMovieDetails(active.id)).then(details=>{
      if(active.type==="tv")setSeasonCounts(previous=>({...previous,[key]:details.number_of_seasons ?? null}));
      const videos=(Array.isArray(details.videos?.results) ? details.videos.results : []) as {site?:string;official?:boolean;key?:string;type?:string}[];
      const official=videos.filter(video=>video.site==="YouTube" && video.official===true && typeof video.key==="string" && /^[a-zA-Z0-9_-]{11}$/.test(video.key));
      const best=official.find(video=>video.type==="Trailer") ?? official.find(video=>video.type==="Teaser");
      setPreviewKeys(previous=>({...previous,[key]:best?.key ?? null}));
    }).catch(()=>setPreviewKeys(previous=>({...previous,[key]:null})));
  },[active,visible,previewEnabled]);
  const currentKey=active ? titleKey(active) : "";
  const trailerKey=previewKeys[currentKey];
  useEffect(()=>{
    if(!previewEnabled || !visible || paused || detailsFocused || rotationSuspended || !trailerKey) return;
    const start=window.setTimeout(()=>setActivePreview(currentKey),2200);
    const stop=window.setTimeout(()=>setActivePreview(null),14200);
    return ()=>{window.clearTimeout(start);window.clearTimeout(stop);setActivePreview(null);};
  },[currentKey,trailerKey,previewEnabled,visible,paused,detailsFocused,rotationSuspended]);
  useEffect(() => {
    const rail = railRef.current;
    const poster = rail?.children[activeIdx];
    if (!rail || !(poster instanceof HTMLElement)) return;

    const posterEnd = poster.offsetLeft + poster.offsetWidth;
    if (poster.offsetLeft < rail.scrollLeft) {
      rail.scrollTo({ left: poster.offsetLeft });
    } else if (posterEnd > rail.scrollLeft + rail.clientWidth) {
      rail.scrollTo({ left: posterEnd - rail.clientWidth });
    }
  }, [activeIdx]);

  if (!active) return null;

  const key = titleKey(active);
  const logoUrl = logos[key];
  const seasonCount = seasonCounts[key];
  const previousArt = previous?.backdrop ?? previous?.poster;
  const artwork = active.backdrop ?? active.poster;

  return (
    <section ref={heroRef} className={styles.hero} aria-labelledby="home-top-ten">
      <div className={styles.artwork} aria-hidden="true">
        {previousArt && <img src={previousArt} alt="" width={1280} height={720} className={previous?.backdrop ? undefined : styles.portraitBackdrop} />}
        {artwork && (
          <img
            key={key}
            src={artwork}
            alt=""
            width={1280}
            height={720}
            className={`${previousArt ? styles.incoming : ""} ${active.backdrop ? "" : styles.portraitBackdrop}`}
            fetchPriority={activeIdx === 0 ? "high" : "auto"}
          />
        )}
        {previewEnabled && visible && !paused && !rotationSuspended && !detailsFocused && activePreview === key && trailerKey && <iframe key={trailerKey} title="Muted official trailer preview" tabIndex={-1} className={styles.preview} src={`https://www.youtube-nocookie.com/embed/${trailerKey}?autoplay=1&mute=1&playsinline=1&controls=0&rel=0&end=12`} allow="autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" />}
      </div>

      <div className={`${heroDetails.shell} ${styles.content}`}>
        <div
          className={styles.details}
          key={key}
          onFocusCapture={event => setDetailsFocused(event.target.matches(":focus-visible"))}
          onBlurCapture={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setDetailsFocused(false);
          }}
        >
          <HeroDetails
            title={active.title}
            logoUrl={logoUrl}
            year={active.year}
            type={active.type}
            duration={seasonCount ? `${seasonCount} season${seasonCount === 1 ? "" : "s"}` : undefined}
            genres={active.genres}
            overview={active.overview}
            rating={rating.value !== null && rating.value >= 1 ? { value: rating.value.toFixed(1), source: rating.source } : null}
          >
            <div className={heroDetails.actions}>
              <button type="button" onClick={() => onPlay(active)} className={`${heroDetails.action} bg-[#a5a0ff] text-[#101020] hover:bg-[#c1bdff]`}>
                <PlayIcon size={19} /> Play
              </button>
              <button type="button" onClick={() => onDetails(active)} className={`${heroDetails.action} border border-white/25 bg-white/10 text-white hover:bg-white/20`}>
                <InfoIcon /> Details
              </button>
            </div>
          </HeroDetails>
        </div>

        <div className={styles.picker}>
          <div className="flex items-center justify-between gap-3"><h2 id="home-top-ten" className="text-sm font-semibold sm:text-base">Featured Today</h2><button type="button" aria-pressed={previewEnabled} className="text-xs text-zinc-300 hover:text-white" onClick={()=>saveLocalPreferences({heroPreviews:!localPreferences().heroPreviews})}>{previewEnabled?"Previews on":"Previews off"}</button><button type="button" className="text-xs text-zinc-300 hover:text-white" onClick={() => setPaused(value => !value)}>{paused ? "Resume" : "Pause"} slideshow</button></div>
          <div className={styles.rail} ref={railRef} role="group" aria-label="Featured titles">
            {top10.map((item, index) => (
              <button
                key={titleKey(item)}
                type="button"
                className={styles.thumbnail}
                aria-current={activeIdx === index ? "true" : undefined}
                aria-label={`${index + 1}. ${item.title}`}
                title={item.title}
                onClick={() => goTo(index)}
              >
                <span className={styles.poster}>
                  {(item.poster ?? item.backdrop) && <img src={item.poster ?? item.backdrop ?? undefined} alt="" width={120} height={180} decoding="async" />}
                </span>
                <span className={styles.caption}>{item.title}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
