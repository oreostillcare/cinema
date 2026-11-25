import { ChevronLeft } from "./Icons";

export function BackButton({ onClick, hidden = false }: { onClick: () => void; hidden?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Back"
      inert={hidden}
      className={`absolute top-5 left-6 z-50 grid size-9 cursor-pointer place-items-center rounded-full border border-white/15 bg-black/40 text-white backdrop-blur-sm transition-[background-color,opacity] hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white ${hidden ? "opacity-0" : ""}`}
    >
      <ChevronLeft />
    </button>
  );
}
