import type { ReactNode } from "react";

/*
 * Encabezado estándar de página, re-vestido a JARVIS: título en Orbitron
 * dorado + descripción mono sobre línea HUD. Misma API que v1
 * (title/description/actions) — también lo consumen activity y
 * workspaces.$id, no cambiar la firma.
 */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div
      className="mb-6 flex flex-col gap-1 border-b pb-4 sm:flex-row sm:items-end sm:justify-between"
      style={{ borderColor: "var(--line)" }}
    >
      <div className="min-w-0">
        <h1 className="truncate font-display text-lg font-bold uppercase tracking-[0.14em] text-gold">
          {title}
        </h1>
        {description && (
          <p className="mt-1 font-mono text-[11px] tracking-wide text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
