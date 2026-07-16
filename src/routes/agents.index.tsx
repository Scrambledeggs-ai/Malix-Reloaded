import { createFileRoute } from "@tanstack/react-router";
import { ContentPage } from "@/components/jarvis/stage";
import { DHead, DSub } from "@/components/jarvis/hud";
import { AgentesDespiertos } from "@/components/agentes/agentes-despiertos";
import { SuscripcionesMini } from "@/components/agentes/suscripciones-mini";
import { CanalesConectados } from "@/components/agentes/canales-conectados";
import { CronConsolidado } from "@/components/agentes/cron-consolidado";
import { Conexiones } from "@/components/agentes/conexiones";
import { Automatizaciones } from "@/components/agentes/automatizaciones";

export const Route = createFileRoute("/agents/")({
  head: () => ({
    meta: [
      { title: "Agentes — Motor Agéntico" },
      {
        name: "description",
        content:
          "Tu imperio agéntico: quién está despierto, canales conectados, cron consolidado, conexiones y automatizaciones.",
      },
    ],
  }),
  component: AgentsPage,
});

/*
 * Capa Agentes — consolida las 5 secciones cross-agent que en v1 vivían en
 * el home (mapa-index-home §16, 17, 18, 22, 24) + la tira de suscripciones
 * del panel "agents" del prototipo. Cada sección es autónoma: trae su data
 * (useLiveData / poll a endpoints) y decide sola sus gates de honestidad
 * (detectando…, return null, empty states con instrucción).
 */
function AgentsPage() {
  return (
    <ContentPage wide>
      <div className="mb-6">
        <DHead>⌬ Agentes</DHead>
        <DSub>Quién está despierto · dónde te escuchan · qué corre solo</DSub>
      </div>

      <div className="flex flex-col gap-10">
        {/* Fila superior: uptime cross-agent + suscripciones compactas */}
        <div className="grid grid-cols-1 items-start gap-x-4 gap-y-10 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <AgentesDespiertos />
          </div>
          <SuscripcionesMini />
        </div>

        <CanalesConectados />
        <CronConsolidado />
        <Conexiones />
        <Automatizaciones />
      </div>
    </ContentPage>
  );
}
