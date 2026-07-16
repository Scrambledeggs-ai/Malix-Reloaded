/*
 * StageLayout — plantilla de las capas insignia (handoff .stage):
 * centro protagonista + panel de detalle derecho de 360px scrolleable.
 *
 * Desktop (lg+): grid [1fr | 360px] que llena el alto disponible entre
 * topbar (56px) y cmdbar (44px); el centro no scrollea, el detalle sí.
 * Tablet/mobile: columna — centro arriba (alto natural), detalle abajo;
 * scrollea la página completa (la cmdbar está oculta en mobile).
 */
import type { ReactNode } from "react";
import { StageCorners } from "./hud";

export function StageLayout({
  center,
  detail,
  centerLabel,
}: {
  center: ReactNode;
  detail: ReactNode;
  /** aria-label del área central (ej. "Núcleo del operador") */
  centerLabel?: string;
}) {
  return (
    <div className="flex flex-col lg:h-[calc(100dvh-56px-44px)] lg:flex-row">
      <section
        aria-label={centerLabel}
        className="relative flex min-h-[420px] flex-1 items-center justify-center overflow-hidden lg:min-h-0"
      >
        <StageCorners className="m-2" />
        {center}
      </section>
      <aside
        className="j-scroll shrink-0 border-t px-4 py-5 lg:w-[360px] lg:overflow-y-auto lg:border-t-0 lg:border-l"
        style={{ borderColor: "var(--line)" }}
      >
        {detail}
      </aside>
    </div>
  );
}

/* Contenedor estándar para las vistas de trabajo (skills, actividad,
   proyectos, ajustes…): padding consistente + ancho máximo legible. */
export function ContentPage({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className={`mx-auto w-full px-4 py-6 md:px-6 ${wide ? "" : "max-w-6xl"}`}>{children}</div>
  );
}
