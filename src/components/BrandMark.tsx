/**
 * Símbolo de marca Proinversores (P + i): el mismo de la app móvil (ícono y
 * animación de arranque). Sin texto: el nombre va al lado en HTML.
 *
 * - `tone="onLight"`: bucle navy + esmeralda de marca, para fondos claros.
 * - `tone="onDark"`: bucle blanco + esmeralda brillante, para fondos navy.
 * - `AppIcon`: el ícono de la app (navy con luz) para login y pantallas sueltas.
 */
const BOWL = "M50 62A22 22 0 1 0 28 40";
const STEM = "M28 50V71a9 9 0 0 0 18 0";

const TONES = {
  onLight: { bowl: "#0A3D62", accent: "#1E8E5A" },
  onDark: { bowl: "#FFFFFF", accent: "#2FC98A" },
} as const;

export function BrandMark({
  size = 24,
  tone = "onLight",
  className,
}: {
  size?: number;
  tone?: keyof typeof TONES;
  className?: string;
}) {
  const c = TONES[tone];
  return (
    <svg
      width={size}
      height={size}
      viewBox="12 11 76 76"
      className={className}
      aria-hidden
      focusable="false"
    >
      <path d={BOWL} fill="none" stroke={c.bowl} strokeWidth={9} strokeLinecap="round" />
      <path d={STEM} fill="none" stroke={c.accent} strokeWidth={9} strokeLinecap="round" />
      <circle cx={50} cy={40} r={7.5} fill={c.accent} />
    </svg>
  );
}

export function AppIcon({ size = 56, className }: { size?: number; className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center ${className ?? ""}`}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.27,
        background: "radial-gradient(circle at 30% 22%, #1B5E8C 0%, #0A3D62 55%, #062A45 100%)",
        boxShadow: "0 6px 18px rgba(10, 61, 98, .25)",
      }}
      aria-hidden
    >
      <BrandMark size={size * 0.6} tone="onDark" />
    </span>
  );
}
