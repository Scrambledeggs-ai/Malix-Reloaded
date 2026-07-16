/**
 * GuardianShield — el escudo animado del Guardián Imperial.
 *
 * Animaciones (mismo lenguaje visual que Motor: halos dorados, aura que late):
 *  - El anillo se "dibuja" hasta llenarse proporcional al score.
 *  - Un barrido tipo radar gira por dentro, como un centinela vigilando.
 *  - El escudo central late suave con un halo del color del tono.
 * Respeta prefers-reduced-motion: si el usuario lo pide, se queda quieto.
 */
import { motion, useReducedMotion } from "framer-motion";
import { ShieldCheck, ShieldAlert, Shield } from "lucide-react";
import type { GuardianTone } from "@/lib/guardian/types";

const TONES: Record<GuardianTone, { ring: string; glow: string; text: string }> = {
  good: { ring: "oklch(0.78 0.15 150)", glow: "rgba(110, 205, 130, 0.45)", text: "#7fce82" },
  gold: { ring: "var(--gold)", glow: "rgba(255, 212, 0, 0.45)", text: "var(--gold)" },
  warn: { ring: "oklch(0.80 0.15 70)", glow: "rgba(245, 180, 70, 0.45)", text: "#f5b446" },
  danger: { ring: "oklch(0.65 0.20 25)", glow: "rgba(230, 110, 90, 0.5)", text: "#e06e5a" },
};

export function GuardianShield({
  score,
  tone,
  size = 220,
}: {
  score: number;
  tone: GuardianTone;
  size?: number;
}) {
  const reduce = useReducedMotion();
  const t = TONES[tone];
  const r = size / 2 - 14;
  const c = 2 * Math.PI * r;
  const filled = c * (score / 100);
  const Icon = tone === "good" ? ShieldCheck : tone === "danger" ? ShieldAlert : Shield;

  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      {/* Aura que late detrás del escudo */}
      <motion.div
        aria-hidden
        className="absolute rounded-full"
        style={{ width: size * 0.7, height: size * 0.7, background: t.glow, filter: "blur(36px)" }}
        animate={reduce ? undefined : { opacity: [0.35, 0.7, 0.35], scale: [0.95, 1.05, 0.95] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
      />

      <svg width={size} height={size} className="relative -rotate-90">
        {/* Pista del anillo */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={5}
          className="text-border"
        />
        {/* Anillo que se llena hasta el score */}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={t.ring}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - filled }}
          transition={{ duration: reduce ? 0 : 1.6, ease: "easeOut" }}
          style={{ filter: `drop-shadow(0 0 6px ${t.glow})` }}
        />
      </svg>

      {/* Barrido tipo radar — un gajo cónico que gira */}
      {!reduce && (
        <motion.div
          aria-hidden
          className="absolute rounded-full"
          style={{
            width: size - 28,
            height: size - 28,
            background: `conic-gradient(from 0deg, transparent 0deg, ${t.glow} 32deg, transparent 60deg)`,
            maskImage: "radial-gradient(circle, transparent 38%, black 39%, black 100%)",
            WebkitMaskImage: "radial-gradient(circle, transparent 38%, black 39%, black 100%)",
            opacity: 0.5,
          }}
          animate={{ rotate: 360 }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "linear" }}
        />
      )}

      {/* Escudo + número del score */}
      <motion.div
        className="absolute flex flex-col items-center justify-center"
        animate={reduce ? undefined : { scale: [1, 1.03, 1] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
      >
        <Icon
          className="mb-1 h-7 w-7"
          style={{ color: t.text, filter: `drop-shadow(0 0 8px ${t.glow})` }}
        />
        <div
          className="text-5xl font-semibold tabular-nums leading-none"
          style={{ color: t.text, fontFamily: "var(--font-pixel)" }}
        >
          {score}
        </div>
        <div className="mt-1 text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          Security Score
        </div>
      </motion.div>
    </div>
  );
}
