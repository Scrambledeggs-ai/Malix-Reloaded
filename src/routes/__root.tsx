import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";

import appCss from "../styles.css?url";

// Tipografía JARVIS self-hosted (@fontsource) — cero requests externos.
// Rajdhani = UI · Orbitron = display/números HUD · JetBrains Mono = data.
import "@fontsource/rajdhani/400.css";
import "@fontsource/rajdhani/500.css";
import "@fontsource/rajdhani/600.css";
import "@fontsource/rajdhani/700.css";
import "@fontsource/orbitron/500.css";
import "@fontsource/orbitron/700.css";
import "@fontsource/orbitron/900.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";

import { JarvisTopBar } from "@/components/jarvis/top-bar";
import { LayerRail, RailNavList } from "@/components/jarvis/layer-rail";
import { JarvisCmdBar } from "@/components/jarvis/cmd-bar";
import { BootOverlay } from "@/components/jarvis/boot-overlay";
import { GuidedTour } from "@/components/jarvis/guided-tour";
import { CommandPalette } from "@/components/command-palette";
import { migrateLegacyStorage } from "@/lib/migrate-storage";

// One-time client-side migration of legacy `claude-os.*` storage keys to
// `motor-agentico.*`. Runs once per browser (sentinel-gated) and is a no-op
// on fresh installs. Imported at module top-level so it runs BEFORE any
// component reads localStorage. SSR-safe (checks `typeof window`).
migrateLegacyStorage();

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-7xl font-black text-gold">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página no encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          La página que buscas no existe o fue movida.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Volver al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Algo salió mal</h1>
        <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
        <button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Reintentar
        </button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Motor Agéntico — Imperio Agéntico" },
      {
        name: "description",
        content:
          "Cockpit operativo para tu stack de IA. Lee localmente tus skills, memoria, gastos y workspaces de Claude Code.",
      },
      { property: "og:title", content: "Motor Agéntico — Imperio Agéntico" },
      { name: "twitter:title", content: "Motor Agéntico — Imperio Agéntico" },
      {
        property: "og:description",
        content:
          "Cockpit operativo para tu stack de IA. Lee localmente tus skills, memoria, gastos y workspaces de Claude Code.",
      },
      {
        name: "twitter:description",
        content:
          "Cockpit operativo para tu stack de IA. Lee localmente tus skills, memoria, gastos y workspaces de Claude Code.",
      },
      // og:image se reintroducirá cuando Motor tenga repo público + screenshot real del dashboard.
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:type", content: "website" },
      { name: "theme-color", content: "#F5B301" },
    ],
    links: [
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16.png" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32.png" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "stylesheet", href: appCss },
      // Fuentes: self-hosted vía @fontsource (imports arriba) — el link a
      // Google Fonts se eliminó en v2 (privacy: cero requests externos).
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  // Dark mode is permanent — set in RootShell's <html className="dark">

  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen w-full bg-transparent text-foreground">
        {/* Shell JARVIS: topbar fija (56px) + riel de capas (88px, md+) +
            command bar (44px, md+). El contenido scrollea entre ambas. */}
        <JarvisTopBar onOpenMobileNav={() => setMobileNavOpen(true)} />
        <LayerRail />

        <Dialog.Root open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
            <Dialog.Content
              aria-label="Menú de navegación"
              className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col overflow-y-auto border-r bg-sidebar md:hidden data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left"
              style={{ borderColor: "var(--line)" }}
            >
              <Dialog.Title className="sr-only">Navegación</Dialog.Title>
              <RailNavList onNavigate={() => setMobileNavOpen(false)} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        {/* pt-14 = topbar; md: pl del riel + pb de la cmdbar. Cada ruta
            maneja su propio padding interno (StageLayout / ContentPage). */}
        <main className="min-w-0 overflow-x-hidden pt-14 md:pb-11 md:pl-[88px]">
          <Outlet />
        </main>

        <JarvisCmdBar />

        {/* Command palette global ⌘K — buscador/navegador. El listener del
            atajo vive dentro del componente, así funciona desde cualquier
            ruta aunque el foco esté en otro lado. */}
        <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />

        {/* Boot ceremony JARVIS — una vez por sesión de browser. */}
        <BootOverlay />

        {/* Recorrido guiado post-onboarding — vive en el shell porque navega
            entre rutas; se dispara por evento (Home / ⌘K "Recorrido"). */}
        <GuidedTour />
      </div>
    </QueryClientProvider>
  );
}
