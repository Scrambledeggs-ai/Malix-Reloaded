---
name: weekly-report
description: Reporte semanal automático — resume los últimos 7 días de actividad de tu stack de IA: costo total, proyectos más activos, modelos usados, skills top, y una comparación con la semana anterior. Escribe el reporte a ~/.motor-agentico/reports/weekly-{YYYY-WNN}.md.
---

# /weekly-report — Resumen Semanal

Genera el reporte semanal de actividad de IA. Lee `live-data.json`, analiza los últimos 7 días comparados con los 7 anteriores, y produce un markdown legible con las métricas clave.

---

## Step 1 — Carga de datos

1. Lee `<repo>/src/data/live-data.json` (siempre disponible tras correr el aggregator).
2. Lee `~/.motor-agentico/config.json` para obtener `valuation.hourlyRateUsd` (default: 120).
3. Si existe, lee el reporte de la semana anterior `~/.motor-agentico/reports/weekly-*.md` para la comparación.

---

## Step 2 — Métricas a calcular

Filtra `daily[]` por los últimos 7 días y los 7 anteriores. Calcula:

| Métrica | Fuente |
|---------|--------|
| Costo total semana | `sum(daily[-7:].cost)` |
| Costo semana anterior | `sum(daily[-14:-7].cost)` |
| Variación % costo | `(esta - ant) / ant * 100` |
| Sesiones totales | `sum(daily[-7:].sessions)` |
| Sesiones semana anterior | `sum(daily[-14:-7].sessions)` |
| Proyectos activos | `recentProjects` con actividad en 7d (usar `cost_usd` real por proyecto) |
| Modelo más usado | `modelUsage[0].model` |
| Costo por modelo | `modelUsage[]` filtrado a 7d |
| Skills activas | `skills.active[]` con uses > 0 en 7d |
| Tiempo ahorrado | `summary.valueExtracted7d * hourlyRateUsd` |

---

## Step 3 — Genera el markdown

Escribe en español tuteo. Estructura:

```markdown
# Reporte Semanal — Semana {N} de {YEAR}
**Período:** {fecha inicio} → {fecha fin}
**Generado:** {timestamp}

---

## Resumen ejecutivo
- **Costo total:** ${X.XX} ({+/-Y%} vs semana anterior)
- **Sesiones:** {N} ({+/-Y%} vs semana anterior)
- **Tiempo de IA ahorrado:** ~{N}h ({$XXX} a tu tarifa)
- **Proyectos activos:** {N}

---

## Actividad por día
| Día | Sesiones | Costo |
|-----|----------|-------|
| {día} | {n} | ${x.xx} |

---

## Top proyectos
| Proyecto | Sesiones | Costo |
|----------|----------|-------|
| {nombre} | {n} | ${x.xx} |

---

## Uso por modelo
| Modelo | Mensajes | Costo | % del total |
|--------|----------|-------|-------------|
| {modelo} | {n} | ${x.xx} | {y}% |

---

## Skills activas esta semana
{lista de skills con uses}

---

## Comparación semanas
| Métrica | Esta semana | Semana ant. | Δ |
|---------|-------------|-------------|---|
| Costo | ${x} | ${y} | {+/-z}% |
| Sesiones | {n} | {m} | {+/-z}% |

---

## Nota del operador
_(espacio para que el operador anote contexto manual)_
```

---

## Step 4 — Escribe el archivo

Ruta: `~/.motor-agentico/reports/weekly-{YYYY-WNN}.md`

Donde `WNN` es el número de semana ISO (e.g. `W26`).

- Si el directorio no existe, créalo con `mkdir -p`.
- Si ya existe el archivo de esta semana, sobreescríbelo (idempotente).

---

## Cron automático

En Linux, `bun run scripts/install-dream-cron.ts` agenda este skill junto al de `/dream`: corre cada domingo a las 08:00, después de refrescar el aggregator. Ver `scripts/install-dream-cron.ts` (`installLinuxWeekly`).

---

## Hard guard rails

- **Solo datos reales de `live-data.json`.** No inventar métricas.
- **Si `daily[]` tiene menos de 7 entradas**, reporta las disponibles sin rellenar vacíos.
- **El markdown debe ser limpio y parseable** — sin HTML inline, sin emojis salvo que el usuario lo pida explícitamente.
- **Tuteo estricto** en todo el texto usuario-visible.
- **Nunca escribir fuera de `~/.motor-agentico/`.** El reporte es read-only contra todo lo demás.
