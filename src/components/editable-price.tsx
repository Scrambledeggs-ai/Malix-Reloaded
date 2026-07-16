import { useState, useRef, useEffect } from "react";
import { Pencil } from "lucide-react";

/**
 * Precio editable inline (restyle JARVIS v2 — número en Orbitron dorado,
 * labels en mono). Muestra "$200 / mes"; click para editar, guarda en blur
 * o Enter (Escape cancela). El override lo persiste el caller
 * (usePriceOverrides → localStorage motor-agentico-price-overrides).
 */
export function EditablePrice({
  value,
  onChange,
  accent = "var(--gold)",
  nullLabel = "crédito",
}: {
  value: number | null;
  onChange: (newPrice: number) => void;
  accent?: string;
  /** Etiqueta junto al "—" cuando no hay precio ("crédito" para
      pay-as-you-go; "definir →" para subs sin precio detectable). */
  nullLabel?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value ?? ""));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      setDraft(String(value ?? ""));
      requestAnimationFrame(() => inputRef.current?.select());
    }
  }, [editing, value]);

  const commit = () => {
    const parsed = parseInt(draft.replace(/[^0-9]/g, ""), 10);
    if (parsed > 0 && Number.isFinite(parsed)) {
      onChange(parsed);
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <span className="inline-flex items-baseline gap-1">
        <span className="font-display text-base font-bold" style={{ color: accent }}>
          $
        </span>
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setEditing(false);
          }}
          className="w-16 border-b bg-transparent font-display text-base font-bold tabular-nums text-foreground outline-none"
          style={{
            caretColor: accent,
            borderColor: "color-mix(in oklab, var(--gold) 40%, transparent)",
          }}
        />
        <span className="font-mono text-[10px] tabular-nums text-muted-foreground">/ mes</span>
      </span>
    );
  }

  return (
    <span
      className="group/price inline-flex cursor-pointer items-baseline gap-1"
      onClick={() => setEditing(true)}
    >
      <span className="font-display text-base font-bold tabular-nums" style={{ color: accent }}>
        {value !== null ? `$${value.toLocaleString("es")}` : "—"}
      </span>
      <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
        {value !== null ? "/ mes" : nullLabel}
      </span>
      <Pencil className="ml-1 h-2.5 w-2.5 text-muted-foreground/40 opacity-0 transition-opacity group-hover/price:opacity-100" />
    </span>
  );
}
