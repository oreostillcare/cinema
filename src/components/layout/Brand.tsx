import { PlayIcon } from "../ui/Icons";

type BrandProps = {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
};

export function Brand({
  className = "",
  markClassName = "",
  wordmarkClassName = "",
}: BrandProps) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div
        className={`cinema-brand-mark flex h-9 w-9 items-center justify-center rounded-xl ${markClassName}`}
      >
        <PlayIcon size={14} />
      </div>
      <span
        className={`text-lg font-bold tracking-tight text-white ${wordmarkClassName}`}
      >
        Cinema
      </span>
    </div>
  );
}
