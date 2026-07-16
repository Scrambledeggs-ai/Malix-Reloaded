/*
 * Panel lateral de la capa Costo — eco del panel "cost" del prototipo
 * JARVIS (VENTANA 5H · % real + $ por modelo), pero con los números REALES:
 *   - Ventanas del plan Claude: ld.usage.claudeWindow.windows[] (pct medido
 *     por el aggregator). Sin medición → nota honesta con instrucción.
 *   - Equivalente API por modelo: modelSplit real × tokenEquivalent de la
 *     ventana elegida. Siempre con el disclaimer "no facturado".
 */
import { DHead, DSub, HudBar, Metric } from "@/components/jarvis/hud";
import { applyPlanToWindow, usePlanOverride } from "@/lib/plan-override";

export function CostSidePanel({
  ld,
  tokenEquivalent,
  spendSub,
}: {
  ld: any;
  tokenEquivalent: number;
  spendSub: string;
}) {
  // Override de plan del operador (Ajustes): remapea nombre + caps; los
  // "usados" siguen siendo la medición real del aggregator.
  const { override } = usePlanOverride();
  const cwRaw = ld?.usage?.claudeWindow;
  const cw = override && cwRaw ? applyPlanToWindow(cwRaw, override) : cwRaw;
  // Multi-ventana si el aggregator la emite; formato viejo (una sola 5h)
  // como fallback — misma cascada que UsagePanel.
  const windows: { label: string; used: number; cap: number; pct: number }[] =
    Array.isArray(cw?.windows) && cw.windows.length > 0
      ? cw.windows
      : cw
        ? [
            {
              label: "Límite 5h",
              used: Number(cw.messagesUsed) || 0,
              cap: Number(cw.messageCap) || 0,
              pct: Number(cw.pctUsed) || 0,
            },
          ]
        : [];

  const modelSplit: { name: string; share: number }[] = Array.isArray(ld?.modelSplit)
    ? ld.modelSplit
    : [];

  return (
    <aside className="space-y-7 xl:border-l xl:pl-5" style={{ borderColor: "var(--line)" }}>
      <section>
        <DHead>ventanas del plan</DHead>
        <DSub>{cw?.plan ? `${cw.plan} · uso medido local` : "uso medido local"}</DSub>
        {windows.length === 0 ? (
          <p className="font-mono text-[10.5px] leading-relaxed text-muted-foreground">
            Uso no medido aún. Corre{" "}
            <code className="text-foreground/80">bun run scripts/aggregate.ts</code> después de
            iniciar sesión en Claude para poblar las ventanas.
          </p>
        ) : (
          windows.map((w) => {
            const pct = Math.max(0, Math.min(100, Number(w.pct) || 0));
            return (
              <div key={w.label}>
                <Metric
                  k={w.label}
                  v={`${Math.round(pct)}%`}
                  tone="gold"
                  title={`${Number(w.used || 0).toLocaleString("es")} de ${Number(w.cap || 0).toLocaleString("es")} turnos`}
                />
                <HudBar pct={pct} label={`${w.label} — ${Math.round(pct)}% usado`} />
              </div>
            );
          })
        )}
      </section>

      <section>
        <DHead>$ por modelo</DHead>
        <DSub>equivalente API · {spendSub}</DSub>
        {modelSplit.length === 0 ? (
          <p className="font-mono text-[10.5px] leading-relaxed text-muted-foreground">
            Aún no detectamos uso por modelo. Corre una sesión de Claude Code y vuelve a correr{" "}
            <code className="text-foreground/80">bun run scripts/aggregate.ts</code>.
          </p>
        ) : (
          <>
            {modelSplit.map((m) => (
              <Metric
                key={m.name}
                k={m.name}
                v={`$${(tokenEquivalent * m.share).toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                tone="gold"
                title={`${Math.round(m.share * 100)}% del equivalente API (${spendSub})`}
              />
            ))}
            <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
              Estimado a tarifas API publicadas — no son montos facturados.
            </p>
          </>
        )}
        {/* Honestidad con modelos recién salidos: si el aggregator vio tokens
            de un modelo que esta versión no tiene tarifado, se DECLARA — su
            costo no entra al equivalente API (jamás un $0 que parezca dato). */}
        {Array.isArray(ld?.modelsWithoutPricing) && ld.modelsWithoutPricing.length > 0 && (
          <p
            className="mt-2 rounded-[8px] border px-2.5 py-2 font-mono text-[10px] leading-relaxed"
            style={{
              borderColor: "rgba(251, 191, 36, 0.3)",
              background: "rgba(251, 191, 36, 0.08)",
              color: "#fbbf24",
            }}
          >
            {ld.modelsWithoutPricing.length === 1
              ? `Detectamos uso de ${ld.modelsWithoutPricing[0]}, un modelo sin tarifa de referencia en esta versión del Motor`
              : `Detectamos uso de ${ld.modelsWithoutPricing.length} modelos sin tarifa de referencia en esta versión del Motor (${ld.modelsWithoutPricing.slice(0, 3).join(", ")}${ld.modelsWithoutPricing.length > 3 ? "…" : ""})`}
            {" — su costo no se suma al equivalente API. Actualiza el Motor cuando salga la versión con sus precios."}
          </p>
        )}
      </section>
    </aside>
  );
}
