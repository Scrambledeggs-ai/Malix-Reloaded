/**
 * Reporte de DEMO del Guardián — se muestra cuando todavía no corriste el
 * scanner (`bun run guardian`). Va con `isExample: true` para que la página
 * pinte el badge "DATOS DEMO", igual que el resto del dashboard.
 *
 * La copia está escrita para alguien que construye con IA pero no sabe (ni
 * tiene por qué saber) de ciberseguridad: nada de jerga, todo con analogías.
 */
import { type GuardianReport, scoreFromChecks, summarize, type GuardianCheck } from "./types";

const checks: GuardianCheck[] = [
  {
    id: "secretos",
    title: "Llaves a la vista",
    category: "secretos",
    status: "danger",
    plain:
      "Revisé tus proyectos y notas buscando 'llaves' (API keys, tokens) escritas en texto plano. Encontré 2.",
    why: "Una API key es como la contraseña de un servicio. Si queda escrita en un archivo, cualquiera que vea ese archivo puede usar tu cuenta y gastar tu dinero.",
    fix: "Muévelas a un archivo .env (que no se comparte) o al gestor de secretos de la herramienta. Y rota la key vieja por si acaso.",
    found: 2,
    items: [
      { label: "~/proyectos/landing/notas.md", detail: "Parece una API key de OpenAI (sk-…)" },
      { label: "~/proyectos/bot/config.txt", detail: "Token largo en texto plano" },
    ],
  },
  {
    id: "git",
    title: "Secretos viajando en Git",
    category: "git",
    status: "warn",
    plain:
      "Miré cuáles de tus proyectos con Git tienen archivos sensibles guardados en el historial. Uno tiene un .env adentro.",
    why: "Git recuerda TODO para siempre. Si subes un .env con tus claves a GitHub, quedan ahí aunque después lo borres — y los bots las buscan en minutos.",
    fix: "Añade '.env' a tu archivo .gitignore. Si ya lo subiste, además rota las claves que contenía.",
    found: 1,
    items: [{ label: "~/proyectos/api-clientes", detail: ".env está siendo rastreado por Git" }],
  },
  {
    id: "credenciales",
    title: "Cómo guardas tus credenciales",
    category: "credenciales",
    status: "ok",
    plain:
      "Revisé los archivos donde se guardan tus accesos (tokens de sesión). Están protegidos como deben.",
    why: "Si un archivo de credenciales se puede leer fácilmente, alguien con acceso a tu equipo podría suplantarte sin tu contraseña.",
    fix: "Nada que hacer aquí. Vas bien.",
    found: 0,
    items: [],
  },
  {
    id: "acceso",
    title: "Quién tiene acceso a tu entorno",
    category: "acceso",
    status: "warn",
    plain:
      "Listé los 'asistentes' y conectores (MCP) que conectaste a Claude. Tienes 5. Dos no los reconozco como oficiales.",
    why: "Cada conector que instalas puede leer parte de tu entorno. Está bien tenerlos, pero conviene saber cuáles son y de dónde salieron — como saber quién tiene copia de tu llave.",
    fix: "Échale un ojo a la lista. Si hay alguno que ya no usas o no recuerdas haber instalado, quítalo.",
    found: 5,
    items: [
      { label: "filesystem", detail: "Acceso a archivos — oficial", status: "ok" },
      { label: "github", detail: "Acceso a tus repos — oficial", status: "ok" },
      { label: "scraper-x", detail: "Conector de terceros — revísalo", status: "warn" },
      { label: "notion", detail: "Acceso a tu Notion — oficial", status: "ok" },
      { label: "tool-unknown", detail: "Origen no identificado", status: "warn" },
    ],
  },
  {
    id: "egreso",
    title: "Qué sale de tu máquina",
    category: "egreso",
    status: "ok",
    plain:
      "Te muestro qué servicios podrían recibir datos tuyos según las claves que tienes activas. Hoy: OpenRouter y Pinecone.",
    why: "Casi todo en Motor es local, pero algunas integraciones sí mandan datos fuera (las que TÚ conectaste). Bueno tenerlo claro para no llevarte sorpresas.",
    fix: "Es solo informativo. Si ves un servicio que ya no usas, borra su API key de tus variables de entorno.",
    found: 2,
    items: [
      { label: "OpenRouter", detail: "Recibe tus prompts cuando usas sus modelos" },
      { label: "Pinecone", detail: "Recibe los textos que indexas en tu memoria" },
    ],
  },
  {
    id: "privacidad",
    title: "Datos personales en tus notas",
    category: "privacidad",
    status: "warn",
    plain:
      "Busqué datos personales (correos, teléfonos) en tus archivos de memoria y notas. Encontré 3 correos.",
    why: "Si luego compartes esas notas o las subes a un buscador de memoria (Pinecone), esos datos personales viajan con ellas sin que te des cuenta.",
    fix: "Si no necesitas esos correos ahí, bórralos. Motor ya anonimiza por defecto lo que muestra, pero el archivo original sigue tal cual.",
    found: 3,
    items: [{ label: "~/.claude/CLAUDE.md", detail: "3 correos electrónicos en el texto" }],
  },
  {
    id: "origen",
    title: "De dónde vienen tus skills",
    category: "origen",
    status: "ok",
    plain:
      "Revisé las skills y plugins que tienes instalados. Ninguno hace cosas raras como ejecutar comandos sin avisar.",
    why: "Una skill es código que corre en tu nombre. Una de fuente desconocida podría hacer más de lo que dice. Mejor saber de dónde salió cada una.",
    fix: "Todo en orden. Cuando instales skills nuevas, intenta que sean de fuentes que reconozcas.",
    found: 0,
    items: [],
  },
];

const score = scoreFromChecks(checks);

// Tendencia de demo: una semana mejorando (de "expuesto" hacia arriba),
// terminando en el score actual para que el último punto calce con el escudo.
const demoHistory = [
  { date: "2026-01-01", score: 22 },
  { date: "2026-01-02", score: 24 },
  { date: "2026-01-03", score: 28 },
  { date: "2026-01-04", score: 27 },
  { date: "2026-01-05", score: 31 },
  { date: "2026-01-06", score: 33 },
  { date: "2026-01-07", score },
];

export const DEMO_GUARDIAN: GuardianReport = {
  generatedAt: "2026-01-07T00:00:00.000Z",
  score,
  isExample: true,
  summary: summarize(checks),
  history: demoHistory,
  checks,
};
