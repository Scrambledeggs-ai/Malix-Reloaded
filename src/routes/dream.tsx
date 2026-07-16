/*
 * Capa Sueño (/dream) — la Revisión del Sueño completa, mudada del home v1
 * (mapa-index-home.md §19). Centro: hero "consola de misión nocturna" HUD
 * con briefing de prescripciones reales y selector de misiones 01/02/03.
 * Panel derecho: una HudCard por prescripción; click = saltar el carrusel
 * a esa card.
 *
 * Estado: los descartes viven en memoria de sesión (igual v1 — reset al
 * reload, nada en localStorage). Datos SIEMPRE vía useLiveData().
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { StageLayout } from "@/components/jarvis/stage";
import { DHead, DSub, HudCard, HudCmd, HudTag } from "@/components/jarvis/hud";
import { CATEGORY_TONES } from "@/components/jarvis/palette";
import { useLiveData } from "@/lib/use-live-data";
import { DreamHero } from "@/components/dream/dream-hero";
import { buildDreamSources } from "@/components/dream/dream-sources-strip";
import {
  CAT_ACCENTS,
  generatedLabel,
  impactLabel,
  type DreamSuggestion,
  type DreamVisible,
} from "@/components/dream/dream-data";

export const Route = createFileRoute("/dream")({
  head: () => ({
    meta: [
      { title: "Sueño — Motor Agéntico" },
      {
        name: "description",
        content:
          "Revisión del Sueño: las prescripciones de mayor impacto encontradas en tu actividad real de IA.",
      },
    ],
  }),
  component: DreamPage,
});

/* Panel derecho — declarado ANTES de DreamPage (regla code-split: nada se
   referencia antes de existir en el módulo). */
function DreamDetailPanel({
  loading,
  prescriptions,
  dismissed,
  generatedAt,
  currentOriginalIndex,
  onJump,
}: {
  loading: boolean;
  prescriptions: DreamSuggestion[];
  dismissed: Set<number>;
  generatedAt: string | null;
  currentOriginalIndex: number | null;
  onJump: (originalIndex: number) => void;
}) {
  const genLabel = generatedLabel(generatedAt);
  /* DSub real: hora + conteo SOLO si existen — nada decorativo. */
  const sub = loading
    ? "cargando datos locales…"
    : prescriptions.length > 0
      ? `${genLabel ? `generado ${genLabel} · ` : ""}${prescriptions.length} prescripcion${prescriptions.length === 1 ? "" : "es"}`
      : "sin corrida del Sueño todavía";

  return (
    <div>
      <DHead>☾ revisión del sueño</DHead>
      <DSub>{sub}</DSub>

      {!loading && prescriptions.length === 0 && (
        <div className="space-y-2">
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            Cuando el Sueño corra su primera noche, cada prescripción aparece aquí como una card.
            Dispáralo ahora:
          </p>
          <HudCmd command={'claude -p "/dream"'} />
        </div>
      )}

      <div className="space-y-3">
        {prescriptions.map((d, i) => {
          const isDismissed = dismissed.has(i);
          const isCurrent = !isDismissed && currentOriginalIndex === i;
          const tone = CATEGORY_TONES[d.cat] ?? "var(--gold)";
          const impact = impactLabel(d);
          return (
            <HudCard
              key={d.id ?? `${d.cat}-${i}`}
              accent={CAT_ACCENTS[d.cat] ?? "gold"}
              interactive={!isDismissed}
              className={isDismissed ? "opacity-45" : ""}
              style={isCurrent ? { borderColor: "var(--gold)" } : undefined}
            >
              {/* Click = saltar el carrusel a esta prescripción. Botón
                  separado del HudCmd para no anidar buttons. */}
              <button
                type="button"
                onClick={() => !isDismissed && onJump(i)}
                disabled={isDismissed}
                className="block w-full cursor-pointer text-left disabled:cursor-default"
              >
                <span className="flex items-center justify-between gap-2">
                  <HudTag color={tone}>{d.cat}</HudTag>
                  {isDismissed && <HudTag>lista ✓</HudTag>}
                </span>
                <span className="mt-1 block text-[13px] leading-snug font-semibold text-foreground">
                  {d.headline}
                </span>
                <span className="mt-1 line-clamp-2 block text-[11px] leading-snug text-muted-foreground">
                  {d.prescription}
                </span>
                {impact && (
                  <span className="mt-1.5 block font-mono text-[10px] text-ok">{impact}</span>
                )}
              </button>
              {d.command && !isDismissed && <HudCmd command={d.command} />}
            </HudCard>
          );
        })}
      </div>
    </div>
  );
}

function DreamPage() {
  const ld = useLiveData();
  const loading = !!ld?.__loading;

  /* Prescripciones REALES inlinadas por el aggregator desde
     ~/.motor-agentico/dreams/dream-{fecha}.json. Se filtran al ingerir las
     entradas sin headline/prescription reales (payload corrupto renderizaba
     cards fantasma vacías y se contaba en "N prescripciones"). Contador,
     carrusel, dots y panel derecho usan SOLO esta lista; si el filtro vacía
     todo → empty state existente. */
  const prescriptions: DreamSuggestion[] = (
    Array.isArray(ld?.dream?.prescriptions) ? ld.dream.prescriptions : []
  ).filter(
    (p: unknown): p is DreamSuggestion =>
      !!p &&
      typeof (p as DreamSuggestion).headline === "string" &&
      (p as DreamSuggestion).headline.trim().length > 0 &&
      typeof (p as DreamSuggestion).prescription === "string",
  );
  const generatedAt: string | null =
    typeof ld?.dream?.generatedAt === "string" ? ld.dream.generatedAt : null;
  /* Modelo SOLO si el dream lo trae — jamás un nombre de modelo asumido. */
  const model: string | null =
    typeof ld?.dream?.model === "string" && ld.dream.model.length > 0 ? ld.dream.model : null;

  /* Descartes en memoria de sesión (igual v1): Saltar y Aplicar hacen lo
     mismo — sacar del carrusel hasta el próximo reload. */
  const [dismissed, setDismissed] = useState<Set<number>>(new Set());
  const [idx, setIdx] = useState(0);

  const visible: DreamVisible[] = prescriptions
    .map((d, i) => ({ ...d, originalIndex: i }))
    .filter((d) => !dismissed.has(d.originalIndex));
  const safeIdx = visible.length > 0 ? idx % visible.length : 0;
  const cur = visible.length > 0 ? visible[safeIdx] : null;

  const sources = buildDreamSources(ld);

  return (
    <StageLayout
      centerLabel="Revisión del Sueño"
      center={
        <DreamHero
          loading={loading}
          totalPrescriptions={prescriptions.length}
          visible={visible}
          cur={cur}
          index={safeIdx}
          generatedAt={generatedAt}
          model={model}
          sources={sources}
          onPrev={() =>
            setIdx((i) => (visible.length > 0 ? (i - 1 + visible.length) % visible.length : 0))
          }
          onNext={() => setIdx((i) => (visible.length > 0 ? (i + 1) % visible.length : 0))}
          onSelect={(visibleIndex) => setIdx(visibleIndex)}
          onDismiss={() => {
            if (!cur) return;
            setDismissed((prev) => {
              const next = new Set(prev);
              next.add(cur.originalIndex);
              return next;
            });
            setIdx(0);
          }}
          onRestore={() => {
            setDismissed(new Set());
            setIdx(0);
          }}
          dismissedCount={dismissed.size}
        />
      }
      detail={
        <DreamDetailPanel
          loading={loading}
          prescriptions={prescriptions}
          dismissed={dismissed}
          generatedAt={generatedAt}
          currentOriginalIndex={cur ? cur.originalIndex : null}
          onJump={(originalIndex) => {
            const pos = visible.findIndex((v) => v.originalIndex === originalIndex);
            if (pos >= 0) setIdx(pos);
          }}
        />
      }
    />
  );
}
