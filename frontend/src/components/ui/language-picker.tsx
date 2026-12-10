import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, Languages } from "lucide-react";
import { cn } from "../../lib/cn";

const OPTIONS: { code: string; name: string; native: string; tag: string }[] = [
  { code: "twi", name: "Twi", native: "Asante Twi", tag: "TW" },
  { code: "dag", name: "Dagbani", native: "Dagbanli", tag: "DA" },
  { code: "eng", name: "English", native: "", tag: "EN" },
  { code: "ewe", name: "Ewe", native: "Eʋegbe", tag: "EE" },
  { code: "gaa", name: "Ga", native: "Gã", tag: "GA" },
  { code: "fat", name: "Fante", native: "Mfantse", tag: "FA" },
];

/** Accessible custom dropdown: click or Enter to open, arrow keys to move, Enter to pick, Escape to close. */
export function LanguagePicker({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = OPTIONS.find((o) => o.code === value) ?? OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    setActive(Math.max(0, OPTIONS.findIndex((o) => o.code === value)));
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, value]);

  const pick = (code: string) => {
    onChange(code);
    setOpen(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setOpen(false);
    if (!open && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      return setOpen(true);
    }
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % OPTIONS.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + OPTIONS.length) % OPTIONS.length);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(OPTIONS[active].code);
    }
  };

  return (
    <div ref={root} className="relative" onKeyDown={onKey}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Language: ${current.name}`}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex h-11 items-center gap-2 rounded-full border bg-white pl-2 pr-3 text-sm font-medium text-soil-950 outline-none transition focus-visible:ring-4 focus-visible:ring-leaf-300/40",
          open ? "border-leaf-500 ring-4 ring-leaf-300/30" : "border-soil-600/15 hover:border-leaf-500/50",
        )}
      >
        <span className="grid size-7 place-items-center rounded-full bg-leaf-700 text-cream-50">
          <Languages className="size-3.5" aria-hidden />
        </span>
        {current.name}
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }} className="text-soil-600">
          <ChevronDown className="size-4" aria-hidden />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listId}
            role="listbox"
            aria-label="Choose a language"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            style={{ transformOrigin: "top right" }}
            className="absolute right-0 z-30 mt-2 w-60 max-w-[calc(100vw-2.5rem)] rounded-2xl border border-soil-600/10 bg-white p-1.5 shadow-[0_12px_32px_-12px_rgba(26,18,11,0.25)]"
          >
            <li className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-soil-600" role="presentation">
              Answer me in
            </li>
            {OPTIONS.map((o, i) => {
              const selected = o.code === value;
              return [
                i === 2 && <li key="sep" role="separator" className="mx-2 my-1 h-px bg-soil-600/10" />,
                <li
                  key={o.code}
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o.code)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition-colors",
                    i === active && "bg-leaf-300/20",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-lg text-[11px] font-bold",
                      selected ? "bg-leaf-700 text-cream-50" : "bg-cream-100 text-soil-800",
                    )}
                  >
                    {o.tag}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-soil-950">{o.name}</span>
                    {o.native && <span className="block text-xs text-soil-600">{o.native}</span>}
                  </span>
                  {selected && <Check className="size-4 shrink-0 text-leaf-700" aria-hidden />}
                </li>,
              ];
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
