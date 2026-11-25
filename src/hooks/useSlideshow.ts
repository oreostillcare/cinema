import { useCallback, useEffect, useRef, useState } from "react";

export function useSlideshow(count: number, paused: boolean, animationDurationMs = 700, autoRotateMs = 10000) {
  const [index, setIndex] = useState(0);
  const [prevIdx, setPrevIdx] = useState<number | null>(null);
  const animationTimeoutRef = useRef<number | null>(null);
  const activeIdx = count ? index % count : 0;

  const goTo = useCallback((idx: number) => {
    if (count < 2) return;
    const nextIdx = (idx + count) % count;
    if (nextIdx === activeIdx) return;
    if (animationTimeoutRef.current !== null) {
      window.clearTimeout(animationTimeoutRef.current);
    }
    setPrevIdx(activeIdx);
    setIndex(nextIdx);
    animationTimeoutRef.current = window.setTimeout(() => {
      setPrevIdx(null);
      animationTimeoutRef.current = null;
    }, animationDurationMs);
  }, [activeIdx, animationDurationMs, count]);

  useEffect(() => {
    if (count < 2 || paused) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!motion.matches) timer = window.setTimeout(() => goTo(activeIdx + 1), autoRotateMs);
    };

    schedule();
    motion.addEventListener("change", schedule);
    return () => {
      window.clearTimeout(timer);
      motion.removeEventListener("change", schedule);
    };
  }, [activeIdx, autoRotateMs, count, goTo, paused]);

  useEffect(() => {
    return () => {
      if (animationTimeoutRef.current !== null) {
        window.clearTimeout(animationTimeoutRef.current);
      }
    };
  }, []);

  return { activeIdx, prevIdx, goTo };
}
