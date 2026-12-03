// A row of toggle chips that replaces a <select>: the selected one is filled ink,
// the others are outlined. `selected` of null means the "all" chip.
export const chipClass = (on: boolean) =>
  `inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border px-4 font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
    on ? "border-ink bg-ink text-surface" : "border-line bg-surface enabled:hover:border-ink"
  }`;

type Option = { value: string; label: string };

export default function ChipGroup({
  label,
  allLabel,
  options,
  selected,
  onSelect,
}: {
  label: string;
  allLabel: string;
  options: Option[];
  selected: string | null;
  onSelect: (value: string | null) => void;
}) {
  const all: { value: string | null; label: string }[] = [{ value: null, label: allLabel }, ...options];
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="mr-1 w-24 shrink-0 text-muted">{label}</span>
      {all.map((o) => (
        <button
          key={o.value ?? "all"}
          type="button"
          aria-pressed={selected === o.value}
          onClick={() => onSelect(o.value)}
          className={chipClass(selected === o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
