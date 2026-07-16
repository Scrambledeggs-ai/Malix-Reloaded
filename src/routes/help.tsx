import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Terminal,
  LayoutDashboard,
  DollarSign,
  Sparkles,
  Brain,
  Activity,
  FolderOpen,
  ShieldCheck,
  Settings,
  Moon,
  Bot,
  Calendar,
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  Zap,
  HelpCircle,
  BookOpen,
} from "lucide-react";
import { ContentPage } from "@/components/jarvis/stage";

export const Route = createFileRoute("/help")({
  head: () => ({
    meta: [
      { title: "Ayuda — Motor Agéntico" },
      { name: "description", content: "Manual de usuario: inicio rápido, capas del dashboard, skills y FAQ." },
    ],
  }),
  component: HelpPage,
});

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        try { navigator.clipboard?.writeText(text); } catch {}
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="absolute right-2 top-2 p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-foreground/10 transition-colors"
      title="Copiar"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

function CodeBlock({ children }: { children: string }) {
  return (
    <div className="relative">
      <pre className="bg-background border border-border rounded-lg px-4 py-3 pr-10 text-[12px] font-mono text-foreground/80 overflow-x-auto">
        {children}
      </pre>
      <CopyButton text={children} />
    </div>
  );
}

function Section({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <section className="mb-10">
      <div className="flex items-center gap-2.5 mb-5 pb-3 border-b border-border">
        <Icon className="h-5 w-5 shrink-0" style={{ color: "var(--gold)" }} />
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 mb-5">
      <div
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold font-mono mt-0.5"
        style={{ background: "var(--gold)", color: "var(--background)" }}
      >
        {n}
      </div>
      <div className="flex-1">
        <div className="font-semibold text-[14px] mb-1">{title}</div>
        <div className="text-[13px] text-muted-foreground leading-relaxed">{children}</div>
      </div>
    </div>
  );
}

function PageCard({ icon: Icon, title, path, description }: { icon: React.ElementType; title: string; path: string; description: string }) {
  return (
    <div className="flex gap-3 p-4 rounded-xl border border-border bg-card hover:border-foreground/20 transition-colors">
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
        style={{ background: "color-mix(in oklch, var(--gold) 15%, transparent)" }}
      >
        <Icon className="h-4 w-4" style={{ color: "var(--gold)" }} />
      </div>
      <div>
        <div className="flex items-center gap-2 mb-0.5">
          <span className="font-semibold text-[13px]">{title}</span>
          <span className="font-mono text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">{path}</span>
        </div>
        <p className="text-[12px] text-muted-foreground leading-relaxed">{description}</p>
      </div>
    </div>
  );
}

function SkillCard({ name, command, description, schedule, output }: {
  name: string; command: string; description: string; schedule: string; output: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden mb-4">
      <div className="flex items-center justify-between px-5 py-3 border-b border-border">
        <div className="flex items-center gap-2">
          <span className="font-mono font-bold text-[13px]" style={{ color: "var(--gold)" }}>{command}</span>
          <span className="text-[11px] text-muted-foreground bg-muted px-2 py-0.5 rounded-full">{schedule}</span>
        </div>
        <span className="text-[11px] text-muted-foreground">{name}</span>
      </div>
      <div className="px-5 py-4 space-y-2">
        <p className="text-[13px] text-muted-foreground leading-relaxed">{description}</p>
        <div className="flex items-start gap-2 text-[12px] text-muted-foreground">
          <span className="shrink-0 font-mono" style={{ color: "var(--gold)" }}>→</span>
          <span>{output}</span>
        </div>
      </div>
    </div>
  );
}

type FaqItem = { q: string; a: React.ReactNode };

function Faq({ items }: { items: FaqItem[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="rounded-lg border border-border overflow-hidden">
          <button
            className="flex w-full items-center justify-between px-4 py-3 text-left text-[13px] font-medium hover:bg-foreground/[0.02] transition-colors"
            onClick={() => setOpen(open === i ? null : i)}
          >
            <span className="flex items-center gap-2">
              <HelpCircle className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              {item.q}
            </span>
            {open === i ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
          </button>
          {open === i && (
            <div className="px-4 pb-4 pt-1 text-[13px] text-muted-foreground leading-relaxed border-t border-border/60">
              {item.a}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const faqItems: FaqItem[] = [
  {
    q: "El dashboard muestra datos demo, ¿qué hago?",
    a: (
      <div className="space-y-2">
        <p>El banner "DATOS DEMO" aparece cuando el aggregator todavía no generó tu <code className="text-foreground/80 bg-muted px-1 rounded">live-data.json</code>. Solución:</p>
        <CodeBlock>~/.bun/bin/bun run scripts/aggregate.ts</CodeBlock>
        <p>Luego recargá el navegador con <kbd className="border border-border rounded px-1.5 py-0.5 text-[11px]">Ctrl+Shift+R</kbd>.</p>
      </div>
    ),
  },
  {
    q: "¿Necesito una API key para usar el dashboard?",
    a: "No. El dashboard es 100% local — lee los archivos JSONL que Claude Code escribe en ~/.claude/projects/. No se necesita ninguna clave de API para verlo funcionar. Las integraciones con OpenRouter u OpenAI son opcionales y solo aparecen en el panel de Conexiones si tenés esas claves configuradas como variables de entorno.",
  },
  {
    q: "¿Con qué frecuencia debo correr el aggregator?",
    a: (
      <div className="space-y-2">
        <p>Manualmente cuando querés ver datos frescos. Si instalás el cron del Sueño, el aggregator corre automáticamente antes y después de cada análisis:</p>
        <CodeBlock>~/.bun/bin/bun run scripts/install-dream-cron.ts</CodeBlock>
        <p>En Linux esto agenda un cron real vía <code className="text-foreground/80 bg-muted px-1 rounded">crontab</code> — no solo imprime el comando para pegar a mano.</p>
      </div>
    ),
  },
  {
    q: "¿Cómo defino mi límite de presupuesto mensual?",
    a: "En la capa Costo, arriba de los KPIs vas a ver un botón con borde punteado que dice \"Definir límite de presupuesto mensual\". Al hacer click podés ingresar tu límite en USD. El dato se guarda en localStorage — no sale de tu navegador.",
  },
  {
    q: "¿Cómo exporto mis datos?",
    a: (
      <div className="space-y-2">
        <p>En la sección Actividad hay dos botones de exportación:</p>
        <ul className="list-disc list-inside space-y-1 ml-2">
          <li><strong>Exportar actividad CSV</strong> — todas las sesiones con modelo, costo y tokens</li>
          <li><strong>Exportar proyectos CSV</strong> — resumen de costo y sesiones por proyecto</li>
        </ul>
        <p>Los archivos se descargan directamente al navegador sin pasar por ningún servidor.</p>
      </div>
    ),
  },
  {
    q: "Veo 'Port 8081 is already in use' al correr bun run dev",
    a: "El servidor ya está corriendo. No hace falta volver a iniciarlo — simplemente abrí localhost:8081 en el navegador.",
  },
  {
    q: "¿Dónde veo el gasto acumulado por proyecto?",
    a: "En Proyectos (/workspaces) — cada tarjeta muestra un badge con el gasto acumulado real en la esquina superior derecha, calculado desde tus sesiones. Solo aparece cuando hay costo mayor a cero.",
  },
  {
    q: "El skill /dream no genera prescripciones útiles",
    a: "El Sueño necesita al menos 5 eventos en un bucket para generar una prescripción. Si recién empezaste a usar Claude Code, usalo unos días y luego invocá /dream. La calidad mejora con más sesiones.",
  },
];

function HelpPage() {
  return (
    <ContentPage>
    <div className="max-w-[900px]">
      <header className="border-b border-border pb-8 mb-10">
        <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground mb-2 flex items-center gap-2">
          <BookOpen className="h-3.5 w-3.5" />
          Manual de usuario
        </div>
        <h1 className="text-4xl font-semibold tracking-tight mb-2">Ayuda</h1>
        <p className="text-sm text-muted-foreground">
          Todo lo que necesitás saber para operar el dashboard desde cero.
        </p>
      </header>

      {/* ── Inicio rápido ── */}
      <Section icon={Zap} title="Inicio rápido">
        <Step n={1} title="Instalá el runtime Bun">
          El dashboard usa Bun como runtime. Si no lo tenés instalado:
          <div className="mt-2">
            <CodeBlock>curl -fsSL https://bun.sh/install | bash</CodeBlock>
          </div>
          <p className="mt-2">Luego reiniciá la terminal para que el PATH se actualice.</p>
        </Step>

        <Step n={2} title="Generá tus datos reales">
          El aggregator lee tus sesiones de Claude Code en <code className="text-foreground/80 bg-muted px-1 rounded">~/.claude/projects/</code> y produce el archivo de datos del dashboard:
          <div className="mt-2">
            <CodeBlock>~/.bun/bin/bun run scripts/aggregate.ts</CodeBlock>
          </div>
          <p className="mt-2">Tarda unos segundos. Al terminar imprime <code className="text-foreground/80 bg-muted px-1 rounded">[aggregate] wrote src/data/live-data.json</code>.</p>
        </Step>

        <Step n={3} title="Abrí el dashboard">
          <div className="mt-1">
            <CodeBlock>~/.bun/bin/bun run dev</CodeBlock>
          </div>
          <p className="mt-2">Luego abrí <strong>http://localhost:8081</strong> en tu navegador. Si ves el banner "DATOS DEMO", volvé al paso 2.</p>
        </Step>

        <div className="mt-4 p-4 rounded-xl border border-border bg-card text-[13px]">
          <p className="font-semibold mb-1">Atajo para volver a ver datos frescos</p>
          <p className="text-muted-foreground mb-2">Después de una sesión de trabajo, corré el aggregator de nuevo y recargá el navegador:</p>
          <CodeBlock>~/.bun/bin/bun run scripts/aggregate.ts</CodeBlock>
        </div>
      </Section>

      {/* ── Capas y vistas del dashboard ── */}
      <Section icon={LayoutDashboard} title="Capas y vistas del dashboard">
        <div className="grid gap-3">
          <PageCard icon={LayoutDashboard} title="Vista" path="/"
            description="Panel principal: Operator Score, gasto en IA, tiempo ahorrado, actividad de Claude Code y suscripciones." />
          <PageCard icon={DollarSign} title="Costo" path="/costo"
            description="Desglose de gasto, ROI de suscripciones, alerta de presupuesto mensual, proyección de gasto al fin de mes y comparador de modelos." />
          <PageCard icon={Brain} title="Memoria" path="/memory"
            description="Grafo interactivo de tus archivos CLAUDE.md y fuentes de memoria vectorial (Obsidian, Pinecone)." />
          <PageCard icon={Moon} title="Sueño" path="/dream"
            description="Prescripciones diarias generadas por el skill /dream: las acciones de mayor impacto sobre tu stack de IA." />
          <PageCard icon={Bot} title="Agentes" path="/agents"
            description="Agentes conectados (Hermes, OpenClaw), automatizaciones y suscripciones activas." />
          <PageCard icon={Sparkles} title="Skills" path="/skills"
            description="Inventario de skills instalados, métricas de uso, calibración de ROI y tus metas de productividad semanales." />
          <PageCard icon={Activity} title="Actividad" path="/activity"
            description="Historial de sesiones con modelo, tokens, costo y duración. Incluye exportar CSV de actividad y de proyectos." />
          <PageCard icon={FolderOpen} title="Proyectos" path="/workspaces"
            description="Carpetas detectadas por el aggregator. Cada tarjeta muestra sesiones, gasto acumulado real y última actividad." />
          <PageCard icon={ShieldCheck} title="Guardián" path="/guardian"
            description="Revisión de seguridad y privacidad de tu entorno de IA — secretos expuestos, higiene de credenciales, accesos MCP — en lenguaje simple." />
          <PageCard icon={Settings} title="Ajustes" path="/settings"
            description="Personalizá tu nombre, tarifa horaria para calcular ROI, y el cron del Sueño." />
        </div>
      </Section>

      {/* ── Skills disponibles ── */}
      <Section icon={Terminal} title="Skills disponibles">
        <p className="text-[13px] text-muted-foreground mb-5 leading-relaxed">
          Los skills son instrucciones para Claude Code. Se invocan con <code className="text-foreground/80 bg-muted px-1.5 py-0.5 rounded">claude -p "/nombre-del-skill"</code> o desde cualquier sesión de Claude Code escribiendo <code className="text-foreground/80 bg-muted px-1.5 py-0.5 rounded">/nombre-del-skill</code> en el prompt.
        </p>

        <SkillCard
          name="Sueño — Revisión diaria"
          command="/dream"
          schedule="Diario · recomendado 07:00"
          description="Analiza las últimas 24 horas de actividad en tu stack de IA: costos, memoria, skills, sesiones y patrones de workflow. Identifica las prescripciones de mayor impacto y las escribe como tarjetas en el dashboard."
          output="~/.motor-agentico/dreams/dream-{fecha}.json — las tarjetas que aparecen en la página /dream"
        />

        <SkillCard
          name="Reporte semanal"
          command="/weekly-report"
          schedule="Semanal · domingos 08:00"
          description="Genera un reporte en markdown con los últimos 7 días de actividad: costo total, variación respecto a la semana anterior, proyectos más activos, uso por modelo y skills activas."
          output="~/.motor-agentico/reports/weekly-{año-WNN}.md — archivo markdown listo para compartir o archivar"
        />

        <div className="mt-5 p-4 rounded-xl border border-border bg-card">
          <div className="flex items-center gap-2 mb-3">
            <Calendar className="h-4 w-4" style={{ color: "var(--gold)" }} />
            <span className="font-semibold text-[13px]">Instalar los crons automáticos (Linux)</span>
          </div>
          <p className="text-[12px] text-muted-foreground mb-3">
            Un solo comando instala ambos: el diario del Sueño y el semanal del reporte, agendados de verdad vía <code className="text-foreground/80 bg-muted px-1 rounded">crontab</code> (no solo imprime un snippet para pegar a mano, como hacía la versión original en esta plataforma).
          </p>
          <CodeBlock>~/.bun/bin/bun run scripts/install-dream-cron.ts</CodeBlock>
          <p className="text-[12px] text-muted-foreground mt-3">
            Para desinstalar: <code className="text-foreground/80 bg-muted px-1 rounded">bun run scripts/install-dream-cron.ts --uninstall</code>
          </p>
        </div>
      </Section>

      {/* ── Features sumadas sobre la base original ── */}
      <Section icon={Sparkles} title="Qué se sumó sobre la base original">
        <div className="grid gap-3 text-[13px]">
          {[
            { title: "Cron real en Linux", desc: "install-dream-cron.ts lee y escribe tu crontab de verdad, en vez de solo mostrar el comando para pegar a mano." },
            { title: "Reporte semanal automático", desc: "El skill /weekly-report se instala solo con bun run setup y corre cada domingo a las 08:00 vía cron en Linux." },
            { title: "Detección de Cursor, Windsurf y Gemini CLI en Linux", desc: "Busca en las rutas estándar (~/.config/, ~/.local/share/) además de las de macOS." },
            { title: "Guardián", desc: "Revisión de seguridad y privacidad de tu entorno de IA — ver /guardian arriba." },
            { title: "Alerta de presupuesto", desc: "Definí un límite mensual en USD en la capa Costo. El dashboard avisa cuando te acercás o superás el límite. Se guarda localmente en tu navegador." },
            { title: "Proyección de gasto", desc: "Calcula tu promedio diario y proyecta cuánto vas a gastar al fin del mes actual. Aparece con al menos 3 días de datos." },
            { title: "Comparador de modelos", desc: "Tabla con costo, mensajes y tokens por modelo, y costo por mensaje para comparar eficiencia." },
            { title: "Gasto por proyecto", desc: "En Proyectos, cada tarjeta muestra el costo acumulado real calculado desde tus sesiones." },
            { title: "Exportar CSV", desc: "Descargá tu historial de actividad o el resumen de proyectos como CSV desde Actividad. No requiere servidor." },
            { title: "Metas de productividad", desc: "En Skills, barras de progreso para tus objetivos semanales de tiempo ahorrado y proyectos activos." },
            { title: "Uso reciente de OpenRouter y validación de OpenAI", desc: "Si tenés esas claves configuradas, el panel de Conexiones muestra el gasto reciente de OpenRouter y valida tu OPENAI_API_KEY." },
          ].map((f) => (
            <div key={f.title} className="flex gap-3 p-3 rounded-lg border border-border bg-card/50">
              <span className="font-mono text-[11px] mt-0.5" style={{ color: "var(--gold)" }}>▸</span>
              <div>
                <span className="font-semibold">{f.title}</span>
                <span className="text-muted-foreground ml-2">{f.desc}</span>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* ── FAQ ── */}
      <Section icon={HelpCircle} title="Preguntas frecuentes">
        <Faq items={faqItems} />
      </Section>
    </div>
    </ContentPage>
  );
}
