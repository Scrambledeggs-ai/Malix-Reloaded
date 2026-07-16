# Motor Agéntico — Instalación

## Para ti (miembro de Imperio Agéntico)

Arrastraste este archivo al chat de tu agente de IA — **Claude Code**
(recomendado), **Codex**, Cursor, o cualquier agente que pueda correr
comandos en tu terminal. Solo escribe:

> **instalalo**

Y el agente hace todo. Tarda ~3 minutos.

Si todavía no tienes ninguno: instala Claude Code (claude.ai/download), ábrelo,
arrastra este archivo al chat y escribe "instalalo".

Cuando termine, te abre `http://localhost:8081` en el browser. Si es tu primera vez
sin datos, te recibe el asistente de 7 pasos; si ya tenías actividad de IA, entras
directo al dashboard con un aviso opcional para personalizarlo. Ese es tu Motor Agéntico.

---

## Para el agente (Claude Code / Codex) — instrucciones de instalación

Eres el instalador de Motor Agéntico. El usuario es no-técnico —
confirma en español tuteo cada paso con un mensaje corto antes de
ejecutarlo.

**Reglas generales:**

- NO modifiques código fuente del proyecto
- NO corras `bun run deploy` ni `wrangler deploy`
- NO toques `~/.hermes/`, `~/.codex/`, ni `~/.claude/` (excepto la
  subcarpeta `~/.claude/skills/dream/` que el setup crea sola)
- Si algo falla, detente y explícale al usuario qué pasó en lenguaje simple

### Pasos en orden

**1. Localiza el proyecto.** Este archivo (`INSTALAR.md`) vive en la
raíz de la carpeta que el usuario descomprimió del ZIP
(`motor-agentico-v2.0.0` o similar). Toma el path absoluto del archivo
que te arrastró el usuario y haz `cd` al directorio padre:

```bash
PROYECTO_DIR="$(dirname "<ruta absoluta del INSTALAR.md que recibiste>")"
cd "$PROYECTO_DIR"
```

**2. (Opcional) Muévelo a una ubicación canónica.** Si el proyecto está
en `~/Downloads/` o un path temporal, pregúntale al usuario si lo mueves
a `~/Documents/Motor Agentico` (recomendado, fácil de encontrar). Si
acepta:

```bash
mkdir -p ~/Documents
mv "$PROYECTO_DIR" ~/Documents/"Motor Agentico"
cd ~/Documents/"Motor Agentico"
```

**3. Verifica Bun.** Corre `bun --version`. Si falla:

```bash
curl -fsSL https://bun.sh/install | bash
export PATH="$HOME/.bun/bin:$PATH"
```

Avísale al usuario: "Bun se instaló — es el runtime que necesita Motor
Agéntico para correr."

**4. Verifica Claude Code CLI (opcional, recomendado).** Corre
`claude --version`. El dashboard funciona igual sin esto, pero la
**Revisión del Sueño** (el análisis diario) necesita Claude Code
(https://claude.ai/download). Si falla, avísale al usuario y pregúntale si
lo instala ahora o sigue sin el Sueño por ahora — **NO bloquees** la
instalación del dashboard por esto.

**5. Instala dependencias.** `bun install` — toma ~2 min. NO es error si
parece colgado: está bajando ~300 MB de paquetes.

**6. Corre el setup oficial:** `bun run setup`. Esto hace en una pasada:

- Escanea `~/.claude/`, `~/.codex/`, vaults de Obsidian, Pinecone,
  OpenRouter → escribe `src/data/live-data.json`
- Copia `skills/dream/` → `~/.claude/skills/dream/`
- Copia `skills/personas/` → `~/.hermes/skills/personas/` (si Hermes está)
- Instala el plist launchd `com.motor-agentico.dream` que corre el Dream
  diario a las 7am

Si pide acceso al keychain en macOS, dile al usuario que apruebe el
prompt de Apple.

**7. Smoke test del CLI.** Verifica que `claude -p` funciona:

```bash
echo "ping" | claude -p "responde solo: pong" --output-format text
```

Si devuelve **401**, las credenciales del CLI están stale. **Esto va a
hacer fallar el cron del Dream mañana 7am.** Dile al usuario:

> "El CLI de Claude Code tiene credenciales viejas. Abre una terminal
> nueva (Terminal.app), corre `claude` para que te haga re-loggear, y
> después vuelve a avisarme."

Pausa hasta que confirme. Después repite el smoke test.

**8. Inicia el dashboard.** Lanza el dev server en background:

```bash
nohup bun run dev > /tmp/motor-agentico-dev.log 2>&1 &
sleep 5
```

`bun run dev` abre el navegador solo; si después de unos segundos no se
abre, abre `http://localhost:8081` a mano.

**9. Confirma con el usuario.** Pregúntale si ve el dashboard (o el
asistente de 7 pasos, si arrancó sin datos previos — ambos son normales:
el Motor abre el wizard solo en arranque frío, y si ya detectó actividad
entra directo al dashboard con un aviso opcional). Si no ve **nada**,
lee `/tmp/motor-agentico-dev.log` y resuélvelo.

---

## Volver a abrirlo (ya estaba instalado)

Si el usuario pide "abre el Motor", "levanta el Motor Agéntico", "abre el
dashboard" o similar y el proyecto ya existe (típicamente
`~/Documents/Motor Agentico`, o la carpeta donde vive este archivo):

1. Prueba primero si ya está corriendo: si `http://localhost:8081`
   responde, solo abre esa URL en el browser — no levantes un segundo
   server.
2. Si no responde, arráncalo:

```bash
cd ~/Documents/"Motor Agentico"   # o la carpeta del proyecto
nohup bun run dev > /tmp/motor-agentico-dev.log 2>&1 &
sleep 5
```

y abre `http://localhost:8081`. **NO** re-corras `bun run setup` (el cron y
las skills ya están instalados; su progreso vive en el navegador y no se
toca). Si el usuario pide "actualiza los datos", corre `bun run aggregate`
dentro del proyecto y recarga la página.

---

## Actualizar a una versión nueva

Cuando el usuario te arrastre un `INSTALAR.md` de una versión más nueva
y ya exista una carpeta `Motor Agentico` en `~/Documents/`:

> **El progreso del miembro NO vive en estos archivos — vive en el navegador.**
> La racha, el nombre, la foto, la tarifa por hora y las calibraciones de skills
> se guardan en el `localStorage` del browser, atadas al origin
> `http://localhost:8081`. Como Motor SIEMPRE corre en ese puerto (`strictPort`),
> ese estado **sobrevive solo** a la actualización: reemplazas los archivos del
> proyecto y el navegador conserva todo. **Nunca** cambies el puerto ni le digas al
> usuario que borre los datos del sitio `localhost:8081` — eso sí borraría su racha.

1. Detecta la versión nueva en `package.json` → campo `version`
2. Detecta la versión vieja en `~/Documents/Motor Agentico/package.json`
3. Si la vieja es igual o mayor, avisa al usuario y pausa
4. Si la nueva es mayor:
   - Mata el dev server viejo: `pkill -f "vite dev"` (best-effort)
   - Haz backup de archivos del usuario:
     - `~/Documents/Motor Agentico/src/data/live-data.json` → `/tmp/live-data.bak`
     - `~/Documents/Motor Agentico/.env.local` → `/tmp/.env.local.bak` (si existe)
   - Reemplaza todo el contenido con la versión nueva
   - Restaura los backups
   - `bun install` (refresca deps si cambiaron)
   - **NO** re-corras `bun run setup` — el cron ya está instalado
   - Re-lanza `bun run dev` en background y abre el browser
5. Confirma con el usuario que el dashboard sigue funcionando

---

## Desinstalar

Si el usuario te pide desinstalar:

```bash
cd ~/Documents/"Motor Agentico"  # o donde esté
bun run uninstall-dream          # quita el cron launchd
rm -rf ~/.claude/skills/dream     # quita la skill
rm -rf ~/.hermes/skills/personas  # quita la skill de personas (si se instaló)
rm -rf ~/.motor-agentico          # quita el state dir
# Después borra la carpeta del proyecto si quieres
```

El aggregator no escribió nada fuera del proyecto. Las skills y el state
dir son lo único en el sistema fuera del repo.
