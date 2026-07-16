# MALIX-Reloaded — estado de la sesión (2026-07-14)

## Qué es esto

Base: Motor Agéntico v2.0.0 (mac, original) + Guardián Imperial (de una
compañera de la academia) + las 15 features originales de Malix (fork Linux
del usuario, hecho sobre v1). Todo el trabajo vive en la rama
`feat/malix-reloaded` del repo `agency-stack` — nada tocó `main`.

**Autorizado para compartir (2026-07-16).** La licencia de Motor Agéntico
(`LICENSE` en esta carpeta) prohíbe redistribuir o re-subir a GitHub sin
permiso explícito. Imperio Agéntico autorizó personalmente al usuario a
subir MALIX-Reloaded para que la comunidad Linux de la academia lo use. Se
está armando el repo público `Scrambledeggs-ai/Malix-Reloaded` con solo el
código de esta carpeta (historia limpia, un commit) y un README que atribuye
el software base a Imperio Agéntico y deslinda responsabilidad por el port a
Linux + Guardián + 15 features (aporte propio, no de Imperio Agéntico).

## Fase actual: PORTADO Y POSTRE COMPLETOS, falta QA visual del usuario

### Hecho y probado (typecheck limpio, aggregator corrido en real)
- Base v2 copiada a `MALIX-Reloaded/` (commit `5d8d851`)
- Linux nativo: cron real vía `crontab`, detección Cursor/Windsurf/Gemini CLI
  en rutas XDG (commit `11e6dda`)
- Guardián Imperial completo, página `/guardian` (commit `95f4010`)
- Presupuesto, proyección de gasto, comparador de modelos, exportar CSV,
  metas de productividad, gasto real por proyecto (commit `4691319`)
- Uso reciente de OpenRouter + validación de OpenAI en Conexiones
  (commit `057bce5`) — **verificado con la key real del usuario, tile muestra
  saldo correctamente**
- Página `/help` con manual de usuario (commit `f904dff`)
- Skill `/weekly-report` + cron semanal domingos 08:00 (commit `8278385`)
- NEXT_STEPS.md inicial (commit `c8706ee`)
- **Postre: PWA + toque visual Malix** (commit `a128e45`) — iconos/favicon/
  manifest de Malix (mascota pingüino), colores del manifest corregidos al
  dorado real de v2 (antes tenía un cyan sin relación), logo del topbar
  cambiado a malix-logo.webp, insignia "v2.0" → "MALIX". El resto de la
  identidad Imperio (texto "Motor Agéntico", Guardián, etc.) se dejó intacta
  a propósito — fue un toque, no un rebrand completo.

### Decisiones tomadas (no son bugs, son juicio de diseño — explicar si se
### pregunta por qué falta algo de la lista original de 15)
- **NO se portó** "sugerencias de skills" de Malix (heurística simple):
  v2 ya tiene `SkillsRecomendadas`, un recomendador más completo
  (evidence-driven, confianza, ahorro estimado) al que solo le falta el
  backend (`recommended: [] as never[]` en aggregate.ts, siempre vacío).
  Meter la versión simple de Malix hubiera duplicado la sección. Si se quiere
  cerrar esto: implementar el motor de recomendación real, no traer el de
  Malix.
- **NO se portó** el toggle "comparar semanas" de Actividad: v2 ya muestra
  un indicador equivalente (+X% esta semana vs. anterior) en
  `DailyActivitySection`. Se juzgó redundante.

## Pendiente

1. **QA visual del usuario** — nadie miró esto en un navegador de verdad
   todavía más que Claude vía curl/HTML crudo. Correr:
   ```
   cd MALIX-Reloaded && bun run dev
   ```
   y click-through manual de todas las páginas (Vista, Costo, Memoria, Sueño,
   Agentes, Skills, Actividad, Proyectos, Guardián, Ayuda, Ajustes).

2. **Cron real nunca se instaló.** El código de
   `scripts/install-dream-cron.ts` compila y pasa el typecheck, pero
   `bun run scripts/install-dream-cron.ts` (sin `--uninstall`) nunca se
   ejecutó de verdad — modificaría el crontab real del sistema, así que se
   evitó sin autorización explícita. Falta: correrlo una vez con el usuario
   presente y confirmar que el cron quedó bien instalado
   (`crontab -l` debería mostrar 2 líneas nuevas: dream diario + weekly-report
   dominical).

3. **Build de producción nunca se probó** (`bun run build`) — solo modo dev
   (`vite dev`). Correr antes de considerar esto "terminado".

4. **`.env.local`** ya está armado en `MALIX-Reloaded/.env.local` con
   `OPENROUTER_API_KEY` del usuario (gitignored, confirmado que no se
   comitea). Si se agrega `OPENAI_API_KEY` en el futuro, mismo archivo, mismo
   patrón — activa el tile "OpenAI API" en Conexiones.

## Cómo retomar

```
cd /home/zenau/agency-stack/projects/motor-agentico-mac-linux/MALIX-Reloaded
git -C /home/zenau/agency-stack log --oneline feat/malix-reloaded -10
bun run scripts/aggregate.ts   # refresca datos reales
bun run dev                     # localhost:8081
```
