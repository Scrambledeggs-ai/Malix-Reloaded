// Translate common tagline patterns coming from live-data (aggregator).
// We do this on render rather than in JSON so the aggregator stays unchanged.
export function translateTagline(tagline: string | null | undefined): string | null {
  if (!tagline) return null;
  return tagline
    .replace(/^connector$/i, "conector")
    .replace(/(\d+) files?$/i, (_, n) => `${n} archivos`)
    .replace(/^connected$/i, "conectado");
}
