// ─── Type definitions + generic sample data ─────────────────────────
// These types are used across the dashboard. The sample data below is
// purely fictional — generic developer scenarios, nothing personal.
// Real data comes from useLiveData() at runtime.

export const operator = {
  name: "Imperial",
  handle: "operator",
  role: "Desarrollador",
};

export type WorkspaceStatus = "healthy" | "stale" | "missing" | "needs review";

export interface Workspace {
  id: string;
  name: string;
  path: string;
  claudeMdStatus: WorkspaceStatus;
  lastRun: string;
  activeSkills: string[];
  recentFiles: { name: string; changed: string }[];
  recentOutputs: { name: string; type: string }[];
  memoryFreshness: number;
  usageToday: number;
  runs7d: number;
  description: string;
  summary: string;
  memoryFiles: { name: string; size: string; updated: string }[];
  sessions: { id: string; started: string; duration: string; status: string }[];
  warnings: string[];
}

export const workspaces: Workspace[] = [
  {
    id: "ecommerce-api",
    name: "E-Commerce API",
    path: "~/projects/ecommerce-api",
    claudeMdStatus: "healthy",
    lastRun: "20m ago",
    activeSkills: ["Code Reviewer", "Unit Test Writer"],
    recentFiles: [
      { name: "src/routes/checkout.ts", changed: "20m ago" },
      { name: "src/models/order.ts", changed: "1h ago" },
    ],
    recentOutputs: [{ name: "checkout-refactor.md", type: "report" }],
    memoryFreshness: 88,
    usageToday: 3.5,
    runs7d: 24,
    description: "REST API para la tienda online.",
    summary: "Workspace activo. Buena cobertura de skills.",
    memoryFiles: [
      { name: "CLAUDE.md", size: "6.2 KB", updated: "1d ago" },
      { name: "decisions.md", size: "2.8 KB", updated: "2d ago" },
    ],
    sessions: [
      { id: "run_a1b2", started: "20m ago", duration: "5m 30s", status: "success" },
      { id: "run_a1b1", started: "2h ago", duration: "8m 12s", status: "success" },
    ],
    warnings: [],
  },
  {
    id: "mobile-app",
    name: "Mobile App",
    path: "~/projects/mobile-app",
    claudeMdStatus: "needs review",
    lastRun: "3h ago",
    activeSkills: ["Bug Fixer", "API Doc Generator"],
    recentFiles: [
      { name: "lib/screens/home.dart", changed: "3h ago" },
      { name: "lib/services/auth.dart", changed: "5h ago" },
    ],
    recentOutputs: [{ name: "auth-flow-review.md", type: "review" }],
    memoryFreshness: 62,
    usageToday: 5.1,
    runs7d: 31,
    description: "App móvil cross-platform.",
    summary: "CLAUDE.md necesita refresh. Dos skills activas.",
    memoryFiles: [{ name: "CLAUDE.md", size: "4.1 KB", updated: "9d ago" }],
    sessions: [{ id: "run_c3d4", started: "3h ago", duration: "12m 08s", status: "success" }],
    warnings: ["CLAUDE.md tiene más de 7 días"],
  },
  {
    id: "internal-docs",
    name: "Internal Docs",
    path: "~/projects/internal-docs",
    claudeMdStatus: "healthy",
    lastRun: "45m ago",
    activeSkills: ["API Doc Generator"],
    recentFiles: [
      { name: "docs/api-reference.md", changed: "45m ago" },
      { name: "docs/getting-started.md", changed: "2h ago" },
    ],
    recentOutputs: [{ name: "api-v2-docs.md", type: "documentation" }],
    memoryFreshness: 91,
    usageToday: 1.8,
    runs7d: 12,
    description: "Documentación del equipo y referencias de API.",
    summary: "Workspace limpio. Documentación al día.",
    memoryFiles: [{ name: "CLAUDE.md", size: "3.5 KB", updated: "2d ago" }],
    sessions: [{ id: "run_e5f6", started: "45m ago", duration: "3m 50s", status: "success" }],
    warnings: [],
  },
  {
    id: "design-system",
    name: "Design System",
    path: "~/projects/design-system",
    claudeMdStatus: "stale",
    lastRun: "4d ago",
    activeSkills: ["Code Reviewer"],
    recentFiles: [{ name: "src/components/Button.tsx", changed: "4d ago" }],
    recentOutputs: [],
    memoryFreshness: 35,
    usageToday: 0,
    runs7d: 3,
    description: "Librería de componentes compartida.",
    summary: "Tranquilo esta semana. Memoria desactualizándose.",
    memoryFiles: [{ name: "CLAUDE.md", size: "2.9 KB", updated: "14d ago" }],
    sessions: [{ id: "run_g7h8", started: "4d ago", duration: "6m 22s", status: "success" }],
    warnings: ["Frescura de memoria bajo 50%"],
  },
];

export const skills = [
  {
    name: "Code Reviewer",
    category: "Coding",
    scope: "global",
    workspace: null,
    lastUsed: "20m ago",
    status: "active",
    inputs: ["diff"],
    outputs: ["md"],
    uses: 85,
    score: 91,
  },
  {
    name: "Unit Test Writer",
    category: "Coding",
    scope: "global",
    workspace: null,
    lastUsed: "1h ago",
    status: "active",
    inputs: ["source"],
    outputs: ["test"],
    uses: 54,
    score: 87,
  },
  {
    name: "API Doc Generator",
    category: "Automation",
    scope: "global",
    workspace: null,
    lastUsed: "45m ago",
    status: "active",
    inputs: ["routes"],
    outputs: ["md"],
    uses: 32,
    score: 82,
  },
  {
    name: "Bug Fixer",
    category: "Coding",
    scope: "global",
    workspace: null,
    lastUsed: "3h ago",
    status: "active",
    inputs: ["error"],
    outputs: ["patch"],
    uses: 41,
    score: 78,
  },
  {
    name: "Dependency Auditor",
    category: "Review",
    scope: "global",
    workspace: null,
    lastUsed: "2d ago",
    status: "stale",
    inputs: ["lockfile"],
    outputs: ["report"],
    uses: 12,
    score: 65,
  },
  {
    name: "Migration Planner",
    category: "Automation",
    scope: "global",
    workspace: null,
    lastUsed: "5d ago",
    status: "stale",
    inputs: ["schema"],
    outputs: ["plan"],
    uses: 8,
    score: 58,
  },
];

export const skillCategories = [
  "Research",
  "Coding",
  "Review",
  "Memory",
  "Video",
  "Design",
  "Automation",
  "Reporting",
] as const;

export const runs = [
  {
    id: "run_a1b2",
    workspace: "E-Commerce API",
    skill: "Code Reviewer",
    started: "20m ago",
    duration: "5m 30s",
    status: "success",
    files: 4,
    outputs: 1,
    tools: ["git", "file edit"],
    tokens: 15200,
    cost: 0.38,
    errors: 0,
    summary: "Revisó el refactor de checkout.",
  },
  {
    id: "run_c3d4",
    workspace: "Mobile App",
    skill: "Bug Fixer",
    started: "3h ago",
    duration: "12m 08s",
    status: "success",
    files: 7,
    outputs: 1,
    tools: ["shell", "file edit"],
    tokens: 28400,
    cost: 0.72,
    errors: 0,
    summary: "Arregló el loop de refresh del token de auth.",
  },
  {
    id: "run_e5f6",
    workspace: "Internal Docs",
    skill: "API Doc Generator",
    started: "45m ago",
    duration: "3m 50s",
    status: "success",
    files: 3,
    outputs: 1,
    tools: ["file edit"],
    tokens: 9800,
    cost: 0.24,
    errors: 0,
    summary: "Generó docs de referencia para la API v2.",
  },
  {
    id: "run_g7h8",
    workspace: "Design System",
    skill: "Code Reviewer",
    started: "4d ago",
    duration: "6m 22s",
    status: "success",
    files: 5,
    outputs: 0,
    tools: ["file edit"],
    tokens: 18100,
    cost: 0.45,
    errors: 0,
    summary: "Revisó las variantes del componente Button.",
  },
];

export const outputs = [
  {
    name: "checkout-refactor.md",
    type: "report",
    workspace: "E-Commerce API",
    run: "run_a1b2",
    skill: "Code Reviewer",
    updated: "20m ago",
    size: "6 KB",
  },
  {
    name: "auth-flow-review.md",
    type: "review",
    workspace: "Mobile App",
    run: "run_c3d4",
    skill: "Bug Fixer",
    updated: "3h ago",
    size: "4 KB",
  },
  {
    name: "api-v2-docs.md",
    type: "documentation",
    workspace: "Internal Docs",
    run: "run_e5f6",
    skill: "API Doc Generator",
    updated: "45m ago",
    size: "12 KB",
  },
];

export type MemorySourceId = string;

export interface MemorySource {
  id: string;
  label: string;
  kind: "local" | "vector";
  color: string;
  vectorCount?: number;
  namespaces?: number;
  dimension?: number;
  tooltip: string;
}

export const memorySources: MemorySource[] = [
  {
    id: "local-notes",
    label: "Notas locales",
    kind: "local",
    color: "#7c3aed",
    tooltip: "Tus notas markdown locales.",
  },
  {
    id: "claude-memory",
    label: "Memoria Claude",
    kind: "local",
    color: "#D97757",
    tooltip: "~/.claude/projects/*/memory/ — capturada por Claude.",
  },
  {
    id: "knowledge-base",
    label: "Knowledge Base",
    kind: "vector",
    color: "#3b82f6",
    vectorCount: 4200,
    namespaces: 3,
    dimension: 1024,
    tooltip: "Store vectorial para el conocimiento del proyecto.",
  },
];

export type MemoryEventType = "edit" | "vectorize" | "recall";
export interface MemoryEvent {
  id: string;
  type: MemoryEventType;
  target: string;
  destination?: string;
  time: string;
  source: string;
  meta?: { hits?: number };
}

export const memoryEvents: MemoryEvent[] = [
  {
    id: "e1",
    type: "edit",
    target: "docs/architecture.md",
    time: "hace 30m",
    source: "local-notes",
  },
  {
    id: "e2",
    type: "recall",
    target: "patrones de diseño de API",
    time: "hace 1h",
    source: "knowledge-base",
    meta: { hits: 3 },
  },
  {
    id: "e3",
    type: "vectorize",
    target: "session-a1b2",
    destination: "knowledge-base",
    time: "hace 2h",
    source: "claude-memory",
  },
];

export const memorySignals = {
  freshness: 72,
  recentlyUpdated: [
    { name: "E-Commerce API / CLAUDE.md", updated: "1d ago" },
    { name: "Internal Docs / CLAUDE.md", updated: "2d ago" },
  ],
  stale: [
    { name: "Design System / CLAUDE.md", updated: "14d ago" },
    { name: "Mobile App / CLAUDE.md", updated: "9d ago" },
  ],
  conflicts: [],
  missing: [],
  archiveCandidates: [],
  recalledThisWeek: 12,
};

export const memoryStats = {
  activeLast7d: 3,
  activatedLast7d: 12,
  totalDataSources: 3,
  missing: 0,
};

export const usageDaily = [
  { day: "Lun", cost: 2.8, runs: 8 },
  { day: "Mar", cost: 4.1, runs: 11 },
  { day: "Mié", cost: 3.5, runs: 9 },
  { day: "Jue", cost: 5.2, runs: 14 },
  { day: "Vie", cost: 4.8, runs: 12 },
  { day: "Sáb", cost: 1.2, runs: 3 },
  { day: "Dom", cost: 3.9, runs: 10 },
];

export const overviewStats = {
  runsToday: 10,
  activeSkills: 4,
  estUsageToday: 10.4,
  filesChangedToday: 19,
  failedRuns: 0,
  staleMemories: 2,
};
