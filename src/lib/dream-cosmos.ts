import dreamCosmosPredawn from "@/assets/dream-cosmos/predawn.webp";
import dreamCosmosLateNight from "@/assets/dream-cosmos/late-night.webp";
import dreamCosmosStarlit from "@/assets/dream-cosmos/starlit.webp";
import dreamCosmosSilentWatch from "@/assets/dream-cosmos/silent-watch.webp";
import dreamCosmosAurora from "@/assets/dream-cosmos/aurora.webp";

// Dream Stories: cosmos variants que cyclan por día del año (mood distinto cada día).
const DREAM_COSMOS_VARIANTS = [
  dreamCosmosPredawn,
  dreamCosmosLateNight,
  dreamCosmosStarlit,
  dreamCosmosSilentWatch,
  dreamCosmosAurora,
];

export function getDailyDreamCosmos(date: Date = new Date()): string {
  const start = new Date(date.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((date.getTime() - start.getTime()) / 86400000);
  return DREAM_COSMOS_VARIANTS[dayOfYear % DREAM_COSMOS_VARIANTS.length];
}

const DREAM_DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const DREAM_MONTH_NAMES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

export function formatDreamDate(date: Date = new Date()): string {
  return `${DREAM_DAY_NAMES[date.getDay()]} · ${date.getDate()} de ${DREAM_MONTH_NAMES[date.getMonth()]}`;
}
