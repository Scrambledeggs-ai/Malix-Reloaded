/*
 * TopBar JARVIS — capa 3 del shell v2 (handoff .topbar):
 * logo + marca + /IMPERIO + chip de versión | estado del sistema, plan
 * real, operador, racha y reloj.
 *
 * Honestidad (regla "no fake numbers"):
 *  - PLAN sale de subscriptions.claude.plan real; sin detección → se omite.
 *  - Badges DATOS DEMO / FALTA SESIÓN se heredan del contrato v1 (gates
 *    isExample + __loading + totalAssistantMessages) y ahora viven en el
 *    shell: visibles en TODAS las capas.
 *  - La racha es la real de useStreak; <1 → no se muestra.
 *
 * Este componente es además EL consumer de useStreak montado en toda ruta
 * (la escritura diaria de la racha vive en su effect — no quitarlo).
 */
import { Link } from "@tanstack/react-router";
import { Menu, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import malixLogo from "@/assets/malix-logo.webp";
import { useLiveData } from "@/lib/use-live-data";
import { usePlanOverride } from "@/lib/plan-override";
import { useStreak } from "@/lib/streak";

const OPERATOR_NAME_KEY = "motor-agentico.operator-name.v1";
const AVATAR_KEY = "motor-agentico.avatar.v1";

function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/* Nombre del operador, reactivo a los StorageEvents sintéticos que dispara
   el wizard al tipear (mismo contrato que SidebarIdentity v1). */
function useOperatorName(): string {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    setName(readStorage(OPERATOR_NAME_KEY));
    const onStorage = (e: StorageEvent) => {
      if (e.key === OPERATOR_NAME_KEY || e.key === null) {
        setName(readStorage(OPERATOR_NAME_KEY));
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const trimmed = (name ?? "").trim();
  return trimmed.length > 0 ? trimmed : "Imperial";
}

/* Avatar del operador (foto del wizard, data-URL en .avatar.v1) — mismo
   contrato reactivo que useOperatorName: StorageEvents reales (e.key exacto)
   y sintéticos del wizard (e.key === null). SSR-safe: null hasta el mount. */
function useOperatorAvatar(): string | null {
  const [avatar, setAvatar] = useState<string | null>(null);
  useEffect(() => {
    setAvatar(readStorage(AVATAR_KEY));
    const onStorage = (e: StorageEvent) => {
      if (e.key === AVATAR_KEY || e.key === null) {
        setAvatar(readStorage(AVATAR_KEY));
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return avatar;
}

function useClock(): string {
  const [time, setTime] = useState("--:--:--");
  useEffect(() => {
    const tick = () => setTime(new Date().toLocaleTimeString("es-ES", { hour12: false }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return time;
}

function TbStat({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <span
      className="hidden font-mono text-[11px] tracking-wider text-muted-foreground uppercase lg:inline"
      title={title}
    >
      {label} <b className="font-medium text-gold">{value}</b>
    </span>
  );
}

export function JarvisTopBar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const ld = useLiveData();
  const streak = useStreak();
  const operator = useOperatorName();
  const avatar = useOperatorAvatar();
  const clock = useClock();

  const isDemoData = ld?.isExample === true && ld?.__loading !== true;
  const hasRealActivity =
    !isDemoData && ld?.__loading !== true && (ld?.summary?.totalAssistantMessages ?? 0) > 0;
  const isColdReal = !isDemoData && ld?.__loading !== true && !hasRealActivity;

  // Plan efectivo: el override manual de Ajustes manda sobre la heurística
  // del aggregator (que a usuarios intensivos de Max 5x los clasificaba
  // como Max 20x — queja real de la comunidad).
  const { effectivePlan } = usePlanOverride();
  const plan: string | undefined = effectivePlan(ld?.subscriptions?.claude?.plan);

  return (
    <header
      className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-4 border-b px-4 md:px-5"
      style={{
        borderColor: "var(--line)",
        background: "linear-gradient(180deg, rgba(10,8,2,0.85), transparent)",
        backdropFilter: "blur(4px)",
      }}
    >
      <button
        type="button"
        onClick={onOpenMobileNav}
        aria-label="Abrir menú de navegación"
        className="text-foreground md:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      <Link to="/" className="flex items-center gap-3" aria-label="Ir a Vista">
        <img
          src={malixLogo}
          alt=""
          className="h-[30px] w-[30px] rounded-md object-cover"
          style={{ filter: "drop-shadow(0 0 10px rgba(245,179,1,0.35))" }}
        />
        <span className="font-display text-[15px] font-black tracking-[3px] text-foreground">
          MOTOR <b className="text-gold">AGÉNTICO</b>
        </span>
      </Link>
      <span className="hidden font-mono text-[10px] tracking-[2px] text-muted-foreground sm:inline">
        /IMPERIO
      </span>
      <span className="hidden rounded-[3px] bg-gold px-1.5 py-0.5 font-mono text-[11px] tracking-wider text-background sm:inline">
        MALIX
      </span>

      {isDemoData ? (
        <span
          className="rounded-[3px] border px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-hud-orange uppercase"
          style={{ borderColor: "var(--hud-orange)" }}
          title="Datos de demo incluidos en el repo. Corre `bun run aggregate` para poblar con tu actividad real de ~/.claude/."
        >
          Datos demo
        </span>
      ) : isColdReal ? (
        <span
          className="rounded-[3px] border px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-destructive uppercase"
          style={{ borderColor: "var(--destructive)" }}
          title="El escaneo corrió pero no encontró actividad. Usa Claude Code y vuelve a correr `bun run aggregate` — si persiste, revisa el permiso Full Disk Access."
        >
          Falta sesión
        </span>
      ) : null}

      <span className="flex-1" />

      {/* Estado del sistema atado a una señal real: /__live-data respondió
          (data real o demo) = el server local está vivo. Durante __loading
          (SSR + fetch en vuelo) el dot es estático gris y dice "conectando…"
          — nunca se afirma "En línea" sin respuesta. */}
      <span className="hidden items-center gap-1.5 font-mono text-[11px] tracking-wider text-muted-foreground uppercase md:flex">
        {ld?.__loading === true ? (
          <>
            <span className="inline-block h-[7px] w-[7px] rounded-full bg-muted-foreground/50" />
            Sistema <b className="font-medium">conectando…</b>
          </>
        ) : (
          <>
            <span
              className="j-pulse inline-block h-[7px] w-[7px] rounded-full bg-ok"
              style={{ boxShadow: "0 0 8px var(--ok)" }}
            />
            Sistema <b className="font-medium text-gold">En línea</b>
          </>
        )}
      </span>
      {plan ? <TbStat label="Plan" value={plan.toUpperCase()} /> : null}
      {/* Avatar del wizard (foto 20px o iniciales del nombre) + señal de
          privacidad: la foto vive solo en este navegador. */}
      {avatar ? (
        <img
          src={avatar}
          alt=""
          title="Tu avatar · guardado solo en este navegador (local)"
          className="hidden h-5 w-5 rounded-full object-cover lg:inline-block"
          style={{ outline: "1px solid var(--gold)", outlineOffset: "1px" }}
        />
      ) : (
        <span
          aria-hidden="true"
          title="Tu avatar · guardado solo en este navegador (local)"
          className="hidden h-5 w-5 items-center justify-center rounded-full font-mono text-[8px] font-bold text-gold lg:inline-flex"
          style={{
            border: "1px solid var(--line)",
            background: "color-mix(in oklab, var(--gold) 10%, transparent)",
          }}
        >
          {operator
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0])
            .join("")
            .toUpperCase()}
        </span>
      )}
      <TbStat label="Operador" value={operator.toUpperCase()} />
      {streak >= 1 ? (
        <TbStat
          label="Racha"
          value={`${streak}D`}
          title={`Llevas ${streak} día${streak === 1 ? "" : "s"} seguido${streak === 1 ? "" : "s"} abriendo Motor`}
        />
      ) : null}
      <span className="hidden font-mono text-[11px] tracking-wider text-muted-foreground tabular-nums md:inline">
        {clock}
      </span>

      <Link
        to="/share"
        aria-label="Compartir tu ROI"
        title="Compartir tu ROI"
        className="text-muted-foreground transition-colors hover:text-gold"
      >
        <Share2 className="h-4 w-4" />
      </Link>
    </header>
  );
}
