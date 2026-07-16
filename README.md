# Malix Reloaded — un motor agéntico para Linux

**Fork no oficial del Motor Agéntico, adaptado para Linux, con Guardián Imperial + 15 mejoras propias.**

Malix Reloaded es un dashboard local que lee lo que ya tienes en disco — sesiones
de Claude Code, skills, memoria, gastos — y lo presenta como un cockpit operativo
en `localhost:8081`. Todo corre en tu máquina: cero telemetría, cero servidor
central, cero datos que salgan.

---

## Instalación rápida (Linux)

Necesitas [Bun](https://bun.sh). Si no lo tienes:

```bash
curl -fsSL https://bun.sh/install | bash
```

Luego:

```bash
cd MALIX-Reloaded
bun install
bun run setup
bun run dev
```

Abre `http://localhost:8081` en el navegador.

## Ver tus datos reales

El aggregator lee tus sesiones de `~/.claude/projects/` y genera el archivo de datos:

```bash
bun run aggregate
```

Corre este comando cada vez que quieras ver datos frescos. Luego recarga el
navegador con `Ctrl+Shift+R`.

---

## Secciones del dashboard

| Sección | Ruta | Qué muestra |
|---------|------|-------------|
| Vista | `/` | Operator Score, gasto en IA, tiempo ahorrado, actividad, Revisión del Sueño |
| Costo | `/costo` | Desglose de gasto, presupuesto mensual, proyección, comparador de modelos, gasto por proyecto |
| Memoria | `/memory` | Grafo de memoria interactivo de tus archivos y workspaces |
| Sueño | `/dream` | Revisión del Sueño diaria a pantalla completa |
| Agentes | `/agents` | Tus agentes monitoreados (Hermes, OpenClaw…) |
| Guardián | `/guardian` | Security Score de tu entorno local (ver abajo) |
| Skills | `/skills` | Inventario de skills con ROI y sugerencias |
| Actividad | `/activity` | Sesiones por día, comparativa de semanas |
| Proyectos | `/workspaces` | Workspaces detectados con gasto y sesiones |
| Ayuda | `/help` | Manual de usuario completo |
| Ajustes | `/settings` | Wizard de personalización y cron |

---

## Guardián Imperial

Módulo de seguridad y privacidad local: reaprovecha el mismo acceso de solo
lectura que ya usa el aggregator (credenciales, MCP, memorias, proyectos) para
revisar tu "muralla" y darte un **Security Score de 0 a 100**, con hallazgos
concretos, por qué importan, y cómo solucionarlos — en lenguaje simple, sin
asustar. Corre con:

```bash
bun run guardian
```

El Guardián Imperial **no es obra de Scrambledeggs-ai**: es el proyecto ganador
de los **Juegos Imperiales V.1** de la academia de Imperio Agéntico, creado por
una compañera de la comunidad. Se integró en este fork con su autorización,
para ofrecer una versión más robusta de Malix Reloaded.

---

## Mejoras propias sobre el Motor Agéntico original

Estas features se agregaron sobre la base del Motor Agéntico:

### Soporte Linux nativo
- **Cron automático vía `crontab`** — instalación y desinstalación del cron del Sueño desde la terminal, sin launchd ni Task Scheduler
- **Detección de apps en rutas XDG** — Cursor, Windsurf y otras herramientas detectadas en las rutas estándar de Linux (`~/.config/`, `~/.local/share/`)
- **Detección de Gemini CLI**

### Integraciones
- **Uso reciente de OpenRouter** — se agrega al dashboard si la clave `OPENROUTER_API_KEY` está presente
- **Validación de OpenAI** — detecta si hay una API key de OpenAI configurada

### Costo y presupuesto
- **Alerta de presupuesto mensual** — límite en USD con alerta visual al acercarse
- **Proyección de gasto** — promedio diario proyectado al fin de mes
- **Gasto real por proyecto** — costo acumulado en USD por workspace
- **Comparador de modelos** — costo, mensajes, tokens y costo por mensaje por modelo

### Análisis y visualización
- **Comparativa de períodos** — últimas dos semanas lado a lado en Actividad
- **Skill `/weekly-report`** — reporte semanal en markdown con tendencias, instalado como cron dominical

### Productividad y UX
- **Metas de productividad** — barras de progreso para objetivos semanales
- **Sugerencias de skills** — recomienda skills según patrones de uso
- **Exportar CSV** — historial de actividad y resumen de proyectos
- **PWA instalable** — manifest con branding e íconos propios de Malix

### Manual de usuario
- **Página `/help`** — inicio rápido, descripción de cada sección, FAQ

Manual completo (guía de instalación y uso paso a paso):
**[claude.ai/code/artifact/52a50d10-cc04-49f3-824a-901a4d34068d](https://claude.ai/code/artifact/52a50d10-cc04-49f3-824a-901a4d34068d)**

---

## Comandos disponibles

```bash
bun run dev             # dashboard en localhost:8081
bun run aggregate       # re-escanear y actualizar datos
bun run build           # build de producción
bun run guardian        # correr el escaneo del Guardián
bun run install-dream   # instalar cron diario + semanal
bun run uninstall-dream # quitar los crons
```

---

## Privacidad

- Todo corre localmente. Ningún dato sale de tu máquina.
- Las únicas llamadas de red son a APIs cuyas claves TÚ provees (OpenRouter, OpenAI).
- `src/data/live-data.json` (tu data agregada) está en `.gitignore` y nunca se commitea.
- El dashboard es de solo lectura. Nunca escribe en `~/.claude/`, `~/.hermes/`, ni Obsidian.

---

## Créditos y atribución

El software base — arquitectura del dashboard, aggregator, Dream prescription
engine, grafo de memoria, wizard de onboarding y shell general — es
**Motor Agéntico**, producto original de **Imperio Agéntico (Benjamín
Carugatti)**. Todos los derechos sobre esa base son de Imperio Agéntico.

Este fork agrega, como aporte propio y bajo responsabilidad exclusiva de
**Scrambledeggs-ai**: el port a Linux nativo y las 15 mejoras listadas arriba.
El módulo **Guardián Imperial** es aparte: es obra de una compañera de la
academia (proyecto ganador de los Juegos Imperiales V.1), integrado aquí con
su autorización — ver detalle en la sección de arriba. Ninguna de estas
adiciones **es responsabilidad de Imperio Agéntico** ni fue desarrollada,
revisada o respaldada por ellos.

La integración con **Hermes Agent** es de [Nous Research](https://github.com/nousresearch/hermes-agent)
(MIT). Motor Agéntico solo observa Hermes — no bundlea código suyo.

> Este fork se comparte con autorización explícita de Imperio Agéntico para
> uso de la comunidad Linux de la academia. Cualquier problema con las partes
> agregadas por Scrambledeggs-ai debe reportarse en este repositorio, no al
> proyecto original.

---

## Licencia

Este fork mantiene los términos de la licencia original del Motor Agéntico
("Personal & Commercial Use License" de Imperio Agéntico). Ver [LICENSE](LICENSE)
y [NOTICE](NOTICE) para el alcance completo y las marcas/arte de terceros.
