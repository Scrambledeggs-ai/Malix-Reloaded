/*
 * Conexiones — integraciones reales detectadas por el aggregator.
 *
 * Contrato (mapa-index-home §22):
 *  - ld.integrations trae SOLO señales verificables (keychain, env vars,
 *    archivos OAuth) — cada entry ya viene connected, sin tiles muertos.
 *  - Sección ENTERA oculta si la lista está vacía (return null).
 *  - Cadena de fallback de logos: LOCAL_LOGO_MAP → CDN simpleicons →
 *    inicial de letra vía onError. MISSING_SIMPLEICONS_SLUGS evita 4xx.
 *  - El fallback de tagline v1 estaba en EN ("connected") — acá va en tuteo.
 */
import { useLiveData } from "@/lib/use-live-data";
import { translateTagline } from "@/lib/translate-tagline";
import { SectionHead } from "./util";

import logoApify from "@/assets/logos/apify.png";
import logoCanva from "@/assets/logos/canva.webp";
import logoFirecrawl from "@/assets/logos/firecrawl.webp";
import logoGamma from "@/assets/logos/gamma.png";
import logoOpenai from "@/assets/logos/openai.png";
import logoOpenrouter from "@/assets/logos/openrouter.svg";
import logoOpenclaw from "@/assets/logos/openclaw.svg";
import logoPinecone from "@/assets/logos/pinecone.webp";
import logoNotebooklm from "@/assets/logos/notebooklm.webp";
import logoSupabase from "@/assets/logos/supabase.webp";
import logoZapier from "@/assets/logos/zapier.webp";
import logoNotion from "@/assets/logos/notion.png";
import logoTelegram from "@/assets/logos/telegram.webp";
import logoYoutube from "@/assets/logos/youtube.svg";
import logoGmail from "@/assets/logos/gmail.svg";
import logoGoogleCalendar from "@/assets/logos/googlecalendar.svg";
import logoGoogleDrive from "@/assets/logos/googledrive.svg";
import logoGoogleGemini from "@/assets/logos/googlegemini.svg";
import logoObsidian from "@/assets/logos/obsidian.svg";
import logoFigma from "@/assets/logos/figma.svg";

// Logos servidos localmente — sin request al CDN para las marcas frecuentes.
const LOCAL_LOGO_MAP: Record<string, string> = {
  apify: logoApify,
  canva: logoCanva,
  firecrawl: logoFirecrawl,
  gamma: logoGamma,
  openai: logoOpenai,
  openrouter: logoOpenrouter,
  openclaw: logoOpenclaw,
  pinecone: logoPinecone,
  notebooklm: logoNotebooklm,
  googlenotebooklm: logoNotebooklm,
  supabase: logoSupabase,
  zapier: logoZapier,
  notion: logoNotion,
  telegram: logoTelegram,
  youtube: logoYoutube,
  gmail: logoGmail,
  googlecalendar: logoGoogleCalendar,
  googledrive: logoGoogleDrive,
  googlegemini: logoGoogleGemini,
  obsidian: logoObsidian,
  figma: logoFigma,
};

// Slugs que Simple Icons no hostea — se salta el CDN directo para que la
// pestaña de red quede limpia y renderice la inicial con color de marca.
// Agrega un slug acá cuando veas un 4xx suyo en network.
const MISSING_SIMPLEICONS_SLUGS = new Set(["instantlyai"]);

type IntegrationTileData = {
  name: string;
  slug: string;
  connected: boolean;
  color: string;
  tagline?: string;
};

export function Conexiones() {
  const ld = useLiveData();
  const integrations: IntegrationTileData[] = Array.isArray(ld?.integrations)
    ? ld.integrations
    : [];

  // Sección oculta si no hay integraciones — nunca tiles inventados.
  if (integrations.length === 0) return null;

  return (
    <section>
      <SectionHead
        eyebrow="conexiones"
        title="Qué tienes enchufado al stack"
        description="Cada herramienta que Motor detectó en tu computadora — MCPs, integraciones, fuentes de memoria. Cuántas más activas, más datos para que el Sueño te dé mejores recomendaciones."
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {integrations.map((it) => (
          <IntegrationTile key={it.name} {...it} />
        ))}
      </div>
    </section>
  );
}

function IntegrationTile({ name, slug, connected, color, tagline }: IntegrationTileData) {
  const local = LOCAL_LOGO_MAP[slug];
  // Slugs sintéticos del aggregator ("codex-<plugin>", "cc-<plugin>") jamás
  // existen en simpleicons — directo a la inicial, sin request externo (404).
  const knownMissing =
    MISSING_SIMPLEICONS_SLUGS.has(slug) || slug.startsWith("codex-") || slug.startsWith("cc-");
  const logo = local ?? (knownMissing ? null : `https://cdn.simpleicons.org/${slug}/${color}`);
  const isLocal = !!local;
  const initial = name.charAt(0);
  return (
    <div
      className={`j-card-corner group relative flex items-center gap-3 overflow-hidden rounded-[10px] border p-3 backdrop-blur-[3px] transition-all ${
        connected ? "hover:-translate-y-0.5 hover:border-gold" : "opacity-60"
      }`}
      style={{
        background: "var(--hud-panel)",
        borderColor: "color-mix(in oklab, var(--gold) 20%, transparent)",
      }}
    >
      {/* Halo sutil con el color de marca al hover — personalidad por tile */}
      {connected && (
        <div
          aria-hidden
          className="pointer-events-none absolute -top-8 -right-8 h-20 w-20 rounded-full opacity-0 blur-2xl transition-opacity group-hover:opacity-50"
          style={{ background: `#${color}` }}
        />
      )}
      <div
        className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-black/40"
        style={{
          borderColor: "var(--line)",
          boxShadow: connected ? `inset 0 0 0 1px #${color}22` : undefined,
        }}
      >
        <span
          aria-hidden
          className="absolute inset-0 flex items-center justify-center font-display text-sm font-semibold tabular-nums"
          style={{ color: `#${color}` }}
        >
          {initial}
        </span>
        {logo && (
          <img
            src={logo}
            alt={name}
            className="relative h-5 w-5 object-contain"
            loading="lazy"
            style={isLocal ? { color: `#${color}`, filter: "none" } : undefined}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
        )}
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold tracking-tight">{name}</div>
        <div className="inline-flex items-center gap-1 truncate text-[10px] text-muted-foreground">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${connected ? "status-dot-online" : "bg-zinc-600"}`}
            style={connected ? { background: "var(--ok)" } : undefined}
          />
          <span className="truncate">
            {translateTagline(tagline) ?? (connected ? "conectado" : "sin conectar")}
          </span>
        </div>
      </div>
    </div>
  );
}
