import { type KeyboardEvent, useEffect, useId } from "react";
import { createPortal } from "react-dom";
import type { Genre } from "../../api/tmdb";
import { useDropdown } from "../../hooks/useDropdown";
import { CheckIcon, ChevronDown } from "./Icons";

export function GenreDropdown({ genres, value, onChange }: {
  genres?: Genre[];
  value?: Genre | null;
  onChange: (genre: Genre) => void;
}) {
  const { open, setOpen, pos, btnRef, wrapRef, listRef } = useDropdown();
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    if (!list) return;
    const option = list.querySelector<HTMLButtonElement>('[aria-checked="true"]') ?? list.querySelector("button");
    if (option) {
      list.scrollTop = Math.max(0, option.offsetTop - (list.clientHeight - option.offsetHeight) / 2);
      option.focus({ preventScroll: true });
    }
  }, [open, listRef]);

  function close() {
    setOpen(false);
    btnRef.current?.focus({ preventScroll: true });
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === "Tab") {
      close();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

    event.preventDefault();
    const options = Array.from(event.currentTarget.querySelectorAll("button"));
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    options[(index + step + options.length) % options.length]?.focus();
  }

  const width = pos ? Math.min(Math.max(200, pos.anchorWidth), pos.viewportWidth - 16) : 200;
  const below = pos ? pos.viewportHeight - pos.top - 8 : 0;
  const above = pos ? pos.anchorTop - 14 : 0;
  const placeAbove = below < 320 && above > below;

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={btnRef}
        type="button"
        disabled={!genres?.length}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen(current => !current)}
        className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60"
      >
        {value?.name ?? "Select genre"}
        <span aria-hidden="true" className={`inline-flex transition-transform ${open ? "rotate-180" : ""}`}>
          <ChevronDown size={14} />
        </span>
      </button>
      {pos && createPortal(
        <div
          id={menuId}
          ref={listRef}
          role="menu"
          aria-label="Genres"
          inert={!open}
          onKeyDown={onMenuKeyDown}
          className="fixed z-[99999] overflow-y-auto rounded-xl border border-white/[0.12] bg-[#1e1e1e] shadow-[0_16px_48px_rgba(0,0,0,0.8)] [scrollbar-color:#333_transparent] [scrollbar-width:thin]"
          style={{
            width,
            left: Math.max(8, Math.min(pos.left, pos.viewportWidth - width - 8)),
            top: placeAbove ? undefined : pos.top,
            bottom: placeAbove ? pos.viewportHeight - pos.anchorTop + 6 : undefined,
            maxHeight: Math.min(320, Math.max(0, placeAbove ? above : below)),
            opacity: open ? 1 : 0,
            transform: open ? "translateY(0) scale(1)" : "translateY(-6px) scale(0.97)",
            pointerEvents: open ? "auto" : "none",
            transition: "opacity 0.18s ease, transform 0.18s ease",
          }}
        >
          {genres?.map(genre => (
            <button
              key={genre.id}
              type="button"
              role="menuitemradio"
              tabIndex={-1}
              aria-checked={value?.id === genre.id}
              onClick={() => { close(); onChange(genre); }}
              className={`flex w-full cursor-pointer items-center justify-between gap-2 border-b border-white/[0.05] px-4 py-2.5 text-left text-sm transition-colors last:border-0 focus-visible:bg-white/10 focus-visible:text-white focus-visible:outline-none ${value?.id === genre.id ? "bg-white/[0.08] text-white" : "text-zinc-400 hover:bg-white/[0.04] hover:text-white"}`}
            >
              {genre.name}
              {value?.id === genre.id && <CheckIcon />}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
