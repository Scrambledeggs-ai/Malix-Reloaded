/*
 * DreamHero — centro de la capa Sueño, la "consola de misión nocturna":
 * marco terminal HUD 100% vectorial (sin foto
 * cosmos), header mono "REVISIÓN DEL SUEÑO // fecha // modelo" con sello de
 * diamantes giratorio, la prescripción actual como BRIEFING (stamp lateral de
 * categoría + headline Rajdhani + texto de consola con prompt ">" + evidencia
 * como líneas de log "›"), selector de misiones 01/02/03 en vez de dots, chip
 * "IMPACTO ▸" y comandos de consola [ SALTAR ] / [ APLICAR ✓ ].
 *
 * FUNCIONAMIENTO IDÉNTICO al hero anterior: carrusel, saltar/aplicar/
 * restaurar, gates anti-frescura-falsa, dos empty states, fuentes en vivo,
 * clipboard con su toast. Toda la lógica de frescura/dismiss viene resuelta
 * por la ruta vía props — acá solo se pinta.
 */
import { useEffect, useState } from "react";
import { StageCorners } from "@/components/jarvis/hud";
import { CATEGORY_TONES, J } from "@/components/jarvis/palette";
import { DreamSourcesStrip, type DreamSource } from "./dream-sources-strip";
import {
  CAT_LABELS,
  dreamAgeDays,
  generatedLabel,
  impactLabel,
  type DreamVisible,
} from "./dream-data";

export function DreamHero({
  loading,
  totalPrescriptions,
  visible,
  cur,
  index,
  generatedAt,
  model,
  sources,
  onPrev,
  onNext,
  onSelect,
  onDismiss,
  onRestore,
  dismissedCount,
}: {
  loading: boolean;
  totalPrescriptions: number;
  visible: DreamVisible[];
  cur: DreamVisible | null;
  index: number;
  generatedAt: string | null;
  model: string | null;
  sources: DreamSource[];
  onPrev: () => void;
  onNext: () => void;
  onSelect: (visibleIndex: number) => void;
  onDismiss: () => void;
  onRestore: () => void;
  dismissedCount: number;
}) {
  const genLabel = generatedLabel(generatedAt);
  const liveCount = sources.filter((s) => s.live).length;
  const noDreamYet = totalPrescriptions === 0;

  /* Headline con gate anti-frescura-falsa: "Anoche" SOLO si el dream es de
     hoy/ayer (age 0 o 1, nunca negativa); más viejo → la fecha real; sin
     generatedAt parseable O con fecha FUTURA (age < 0: reloj desincronizado,
     JSON editado a mano) → forma neutra sin afirmar cuándo (nunca frescura
     inventada). */
  const headline = (() => {
    if (loading) return "Leyendo tus datos locales…";
    if (visible.length === 0) return "El Sueño está esperando despertar.";
    const n = visible.length;
    const ideas = `${n} idea${n === 1 ? "" : "s"} que vale la pena ver.`;
    const age = dreamAgeDays(generatedAt);
    if (age === null || age < 0) return `Encontré ${ideas}`;
    if (age > 1) {
      const fecha = new Date(generatedAt!).toLocaleDateString("es", {
        day: "numeric",
        month: "long",
      });
      return `El ${fecha} encontré ${ideas}`;
    }
    return `Anoche encontré ${ideas}`;
  })();

  /* Sub honesto: con dream real, el conteo de fuentes es real (liveCount se
     computa de live-data); sin dream, pitch sin ningún número. Gate
     anti-frescura-falsa: "tus últimas 24h" SOLO si el dream es de hoy/ayer;
     más viejo → las 24h previas a su fecha real; sin generatedAt parseable o
     con fecha futura (age < 0) → solo el conteo de fuentes, sin claim
     temporal. */
  const sub = (() => {
    if (loading) return "";
    if (noDreamYet)
      return "Mientras duermes, el Sueño lee tu actividad real — Claude Code, memoria, skills, integraciones — y al despertar te entrega las mejoras de mayor impacto.";
    const fuentes = `${liveCount} de ${sources.length} fuentes en vivo`;
    const age = dreamAgeDays(generatedAt);
    if (age === null || age < 0) return fuentes;
    if (age > 1) {
      const fecha = new Date(generatedAt!).toLocaleDateString("es", {
        day: "numeric",
        month: "long",
      });
      return `Análisis de las 24h previas al ${fecha} · ${fuentes}`;
    }
    return `Análisis de tus últimas 24h en todo tu stack · ${fuentes}`;
  })();

  return (
    <div
      className="relative m-3 flex max-h-[calc(100%-24px)] w-[min(94%,680px)] flex-col overflow-hidden rounded-lg border"
      style={{
        borderColor: "color-mix(in oklab, var(--gold) 26%, transparent)",
        background: "rgba(6,9,6,0.86)",
      }}
    >
      {/* Aurora MÁS sutil que la v1 (opacity baja) — la media query de
          prefers-reduced-motion de styles.css la congela sola. */}
      <div className="j-aurora" style={{ opacity: 0.18 }} aria-hidden />
      {/* Scanline local del monitor de misión — estática (cero motion). */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          opacity: 0.05,
          mixBlendMode: "overlay",
          background: "repeating-linear-gradient(0deg, #fff 0 1px, transparent 1px 3px)",
        }}
      />
      <StageCorners />

      {/* Header terminal: sello giratorio + línea mono // + restaurar.
          fecha y modelo SOLO si existen (nunca una hora/modelo inventado). */}
      <div
        className="relative z-[2] flex flex-wrap items-center gap-2.5 border-b px-4 py-2.5"
        style={{
          borderColor: "var(--line)",
          background: "color-mix(in oklab, var(--gold) 5%, transparent)",
        }}
      >
        <DreamSeal />
        <span className="min-w-0 flex-1 truncate font-mono text-[10px] uppercase tracking-[2px]">
          <span className="text-ok">● </span>
          <span className="text-gold">Revisión del Sueño</span>
          {genLabel && (
            <span className="text-muted-foreground">
              {" "}
              {"//"} generado {genLabel}
            </span>
          )}
          {model && (
            <span className="text-muted-foreground">
              {" "}
              {"//"} {model}
            </span>
          )}
        </span>
        {dismissedCount > 0 && (
          <button
            type="button"
            onClick={onRestore}
            className="rounded-[4px] border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.18em] text-foreground transition-colors hover:border-gold"
            style={{
              borderColor: "var(--line)",
              background: "color-mix(in oklab, var(--gold) 10%, transparent)",
            }}
          >
            Restaurar descartadas
          </button>
        )}
      </div>

      {/* Briefing headline (mismos gates de honestidad que siempre) */}
      <div className="relative z-[2] px-4 pt-3 pb-1">
        <h1 className="font-sans text-[21px] leading-[1.15] font-bold text-foreground md:text-[24px]">
          {headline}
        </h1>
        {sub && (
          <div className="mt-1 font-mono text-[10px] tracking-wide text-muted-foreground">
            {sub}
          </div>
        )}
      </div>

      {/* Cuerpo: briefing de la misión actual (o empty states) */}
      <div className="relative z-[2] flex min-h-0 flex-1 items-stretch px-4 py-3">
        {loading ? (
          <div className="w-full py-10 text-center font-mono text-[11px] text-muted-foreground">
            Cargando datos locales…
          </div>
        ) : visible.length === 0 ? (
          <DreamEmptyState noDreamYet={noDreamYet} />
        ) : (
          cur && <DreamBriefing cur={cur} index={index} total={visible.length} />
        )}
      </div>

      {/* Pie de consola: selector de misiones + impacto + comandos */}
      {!loading && visible.length > 0 && cur && (
        <div
          className="relative z-[2] flex flex-wrap items-center gap-2.5 border-t px-4 py-2.5"
          style={{ borderColor: "var(--line)" }}
        >
          <button
            type="button"
            onClick={onPrev}
            aria-label="Anterior"
            className={NAV_BTN_CLS}
            style={NAV_BTN_STYLE}
          >
            ‹
          </button>
          {/* Selector de misiones: índices 01/02/03… (el activo en dorado
              con bracket), clickeables — reemplaza los dots v1. */}
          <div className="flex items-center gap-1 px-0.5">
            {visible.map((v, i) => {
              const nn = String(i + 1).padStart(2, "0");
              const active = i === index;
              return (
                <button
                  key={v.originalIndex}
                  type="button"
                  onClick={() => onSelect(i)}
                  aria-label={`Ir a la prescripción ${i + 1}`}
                  aria-current={active ? "true" : undefined}
                  className={`px-0.5 font-mono text-[10.5px] tracking-wide transition-colors ${
                    active ? "font-bold text-gold" : "text-muted-foreground hover:text-gold-hi"
                  }`}
                >
                  {active ? `[${nn}]` : nn}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onNext}
            aria-label="Siguiente"
            className={NAV_BTN_CLS}
            style={NAV_BTN_STYLE}
          >
            ›
          </button>
          <span className="min-w-0 flex-1" />
          {/* Chip HUD de impacto — SOLO campos reales (impactLabel ya gatea
              con Number.isFinite; null = no se muestra nada). */}
          {impactLabel(cur) && (
            <span
              className="rounded-[4px] border px-2 py-[3px] font-mono text-[10px] tracking-wider text-gold"
              style={{
                borderColor: "color-mix(in oklab, var(--gold) 35%, transparent)",
                background: "color-mix(in oklab, var(--gold) 8%, transparent)",
              }}
              title="Impacto estimado si actúas"
            >
              IMPACTO ▸ {impactLabel(cur)}
            </span>
          )}
          <button
            type="button"
            onClick={onDismiss}
            title="Saltar esta sugerencia"
            className="rounded-[6px] border px-3 py-1.5 font-mono text-[11px] font-semibold tracking-[0.14em] text-foreground transition-colors hover:border-gold"
            style={{ borderColor: "var(--line)", background: "transparent" }}
          >
            [ SALTAR ]
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-[6px] border border-gold bg-gold px-3 py-1.5 font-mono text-[11px] font-semibold tracking-[0.14em] transition-opacity hover:opacity-90"
            style={{ color: "#1a1304" }}
          >
            [ APLICAR ✓ ]
          </button>
        </div>
      )}

      {/* Fuentes en vivo del Sueño — oculto mientras carga para no afirmar
          "0 de 6" antes de tener la respuesta real. */}
      {!loading && <DreamSourcesStrip sources={sources} />}
    </div>
  );
}

const NAV_BTN_CLS =
  "h-[26px] w-[26px] rounded-[5px] border font-mono text-sm leading-none text-foreground transition-colors hover:border-gold";
const NAV_BTN_STYLE = { borderColor: "var(--line)", background: "transparent" } as const;

/* Briefing de la misión actual — stamp lateral de categoría con su tono,
   headline Rajdhani, prescripción como consola con prompt ">", evidencia como
   líneas de log "›" y comando copiable con su toast (misma mecánica v1). */
function DreamBriefing({ cur, index, total }: { cur: DreamVisible; index: number; total: number }) {
  const tone = CATEGORY_TONES[cur.cat] ?? J.gold;
  const [copyToast, setCopyToast] = useState(false);

  /* Al navegar a otra prescripción se resetea el feedback de copia (el
     análogo v2 del "reset del stream al navegar" — el streaming del sidecar
     era dead code y NO se porta: copiar es la única acción). */
  useEffect(() => {
    setCopyToast(false);
  }, [cur.originalIndex]);

  const copyCommand = () => {
    if (!cur.command) return;
    navigator.clipboard?.writeText(cur.command).then(() => {
      setCopyToast(true);
      setTimeout(() => setCopyToast(false), 4000);
    });
  };

  const stampText = `${cur.cat} · ${CAT_LABELS[cur.cat] ?? "sugerencia"}`;

  return (
    <div className="flex min-w-0 flex-1 items-stretch gap-3">
      {/* Stamp/sello lateral de categoría (md+) — vertical, con el tono de
          la categoría. En mobile se apila como chip horizontal (abajo). */}
      <span
        aria-hidden
        className="hidden shrink-0 items-center justify-center rounded-[4px] border px-1 py-2 font-mono text-[9px] uppercase [writing-mode:vertical-rl] tracking-[2.5px] md:flex"
        style={{
          borderColor: `color-mix(in oklab, ${tone} 40%, transparent)`,
          background: `color-mix(in oklab, ${tone} 10%, transparent)`,
          color: tone,
        }}
      >
        {stampText}
      </span>

      <div className="j-scroll min-w-0 flex-1 overflow-y-auto py-0.5 pr-1">
        {/* Chip horizontal del stamp solo en mobile */}
        <span
          className="mb-1.5 inline-block rounded-[3px] border px-1.5 py-[2px] font-mono text-[9px] uppercase tracking-[2px] md:hidden"
          style={{
            borderColor: `color-mix(in oklab, ${tone} 40%, transparent)`,
            background: `color-mix(in oklab, ${tone} 10%, transparent)`,
            color: tone,
          }}
        >
          {stampText}
        </span>
        <div className="font-mono text-[9px] uppercase tracking-[0.24em] text-muted-foreground">
          Briefing {String(index + 1).padStart(2, "0")}/{String(total).padStart(2, "0")}
        </div>
        <div className="mt-1 mb-1.5 font-sans text-[19px] leading-[1.2] font-bold text-foreground">
          {cur.headline}
        </div>
        <p className="font-mono text-[11.5px] leading-[1.55] text-foreground/85">
          <span aria-hidden className="text-gold select-none">
            {">"}{" "}
          </span>
          {cur.prescription}
        </p>
        {Array.isArray(cur.evidence) && cur.evidence.length > 0 && (
          <ul className="mt-2.5 space-y-1">
            {cur.evidence.map((e, i) => (
              <li
                key={i}
                className="relative pl-3.5 font-mono text-[10.5px] leading-snug text-muted-foreground"
              >
                <span aria-hidden className="absolute left-0" style={{ color: tone }}>
                  ›
                </span>
                {e}
              </li>
            ))}
          </ul>
        )}
        {cur.command && (
          <>
            <button
              type="button"
              onClick={copyCommand}
              title="Copiar al portapapeles"
              className="mt-2.5 block w-full cursor-copy overflow-hidden rounded-[5px] border px-2 py-1.5 text-left font-mono text-[10.5px] break-all text-gold-hi transition-colors hover:border-gold"
              style={{
                background: "color-mix(in oklab, var(--gold) 7%, transparent)",
                borderColor: "var(--line)",
              }}
            >
              {cur.command}
            </button>
            {copyToast && (
              <div
                className="mt-2 rounded-md border px-2.5 py-1.5 font-mono text-[10px]"
                style={{
                  color: "var(--gold-hi)",
                  borderColor: "color-mix(in oklab, var(--gold) 35%, transparent)",
                  background: "color-mix(in oklab, var(--gold) 10%, transparent)",
                }}
              >
                Copiado al portapapeles. Pégalo en Claude Code para correrlo.
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* Dos empty states DISTINTOS (contrato):
   - sin dream JSON todavía → instrucción exacta para salir del vacío
   - hay dream pero todo descartado → "Listo por hoy." */
function DreamEmptyState({ noDreamYet }: { noDreamYet: boolean }) {
  return (
    <div
      className="w-full self-center rounded-md border px-6 py-8 text-center"
      style={{
        borderColor: "color-mix(in oklab, var(--ok) 35%, transparent)",
        background: "color-mix(in oklab, var(--ok) 8%, transparent)",
      }}
    >
      <div aria-hidden className="mb-2 text-xl text-ok">
        ✓
      </div>
      {noDreamYet ? (
        <>
          <p className="mx-auto max-w-[52ch] text-[13px] leading-relaxed text-foreground/85">
            Cada mañana a las 7:00, el Sueño analiza tus últimas 24h y te entrega las mejoras de
            mayor impacto al despertar. Vas a verlas aquí tras la primera corrida — o dispáralo
            ahora:
          </p>
          <code
            className="mt-3 inline-block rounded-[5px] border px-3 py-1.5 font-mono text-[11px] text-gold-hi"
            style={{
              borderColor: "var(--line)",
              background: "color-mix(in oklab, var(--gold) 7%, transparent)",
            }}
          >
            claude -p "/dream"
          </code>
        </>
      ) : (
        <p className="text-[13px] text-foreground/85">Listo por hoy. Nada más para esta noche.</p>
      )}
    </div>
  );
}

/* Sello de diamantes — el anillo identidad del Sueño, encogido a insignia
   giratoria junto al header. Gira con .j-spin-s; la media query de
   prefers-reduced-motion de styles.css lo congela sola. */
function DreamSeal() {
  return (
    <svg viewBox="0 0 140 140" className="h-[26px] w-[26px] shrink-0" aria-hidden>
      <g className="j-spin-s" style={{ transformOrigin: "70px 70px" }}>
        <circle cx="70" cy="70" r="44" fill="none" stroke={J.gold} strokeWidth="3" opacity=".55" />
        <rect x="63" y="19" width="14" height="14" transform="rotate(45 70 26)" fill={J.goldHi} />
        <rect
          x="94"
          y="32"
          width="13"
          height="13"
          transform="rotate(45 100.5 38.5)"
          fill={J.gold}
        />
        <rect x="107" y="63" width="14" height="14" transform="rotate(45 114 70)" fill={J.goldHi} />
        <rect
          x="94"
          y="94"
          width="13"
          height="13"
          transform="rotate(45 100.5 100.5)"
          fill={J.gold}
        />
        <rect x="63" y="106" width="14" height="14" transform="rotate(45 70 113)" fill={J.goldHi} />
        <rect
          x="33"
          y="94"
          width="13"
          height="13"
          transform="rotate(45 39.5 100.5)"
          fill={J.gold}
        />
        <rect x="19" y="63" width="14" height="14" transform="rotate(45 26 70)" fill={J.goldHi} />
        <rect x="33" y="32" width="13" height="13" transform="rotate(45 39.5 38.5)" fill={J.gold} />
      </g>
      <circle cx="70" cy="70" r="12" fill={J.goldHi} />
    </svg>
  );
}
