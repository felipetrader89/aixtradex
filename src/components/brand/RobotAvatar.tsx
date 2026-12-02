// Avatares do cliente (2026-12-02): robozinhos no estilo do ícone da Ai X. 6 cores × 2 estilos
// Cor sólida + sombra (sem degradê com id: o mesmo id em vários SVGs some quando o primeiro está escondido).
// (m = capacete com visor e antena; f = cabeça arredondada com fone, cílios e antena de coração). Sem imagem: SVG puro.
export const AVATAR_COLORS = [
  { k: "1", main: "#33d6a0", dark: "#0e6b52" },
  { k: "2", main: "#38bdf8", dark: "#0c4a6e" },
  { k: "3", main: "#a78bfa", dark: "#4c1d95" },
  { k: "4", main: "#fbbf24", dark: "#78350f" },
  { k: "5", main: "#fb7185", dark: "#881337" },
  { k: "6", main: "#cbd5e1", dark: "#334155" },
] as const;
export const AVATARS = [...AVATAR_COLORS.map((c) => `m${c.k}`), ...AVATAR_COLORS.map((c) => `f${c.k}`)];
export const DEFAULT_AVATAR = "m1";

export function RobotAvatar({ id, size = 40, className = "" }: { id?: string | null; size?: number; className?: string }) {
  const v = id && AVATARS.includes(id) ? id : DEFAULT_AVATAR;
  const fem = v[0] === "f";
  const c = AVATAR_COLORS.find((x) => x.k === v.slice(1)) ?? AVATAR_COLORS[0];
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={`shrink-0 ${className}`} role="img" aria-label="avatar">
      <circle cx="32" cy="32" r="31" fill="#0b1929" stroke={c.main} strokeOpacity="0.45" strokeWidth="1.5" />
      {fem ? (
        <>
          {/* antena de coração */}
          <line x1="32" y1="13" x2="32" y2="18" stroke={c.main} strokeWidth="2" />
          <path d="M32 13.5c-1.2-2.6-5-1.8-4.4 1 .4 1.8 2.6 3.2 4.4 4.3 1.8-1.1 4-2.5 4.4-4.3.6-2.8-3.2-3.6-4.4-1Z" fill={c.main} transform="translate(0 -4)" />
          {/* fones */}
          <rect x="11" y="27" width="7" height="14" rx="3.5" fill={c.main} />
          <rect x="46" y="27" width="7" height="14" rx="3.5" fill={c.main} />
          {/* cabeça */}
          <rect x="16" y="18" width="32" height="30" rx="15" fill={c.main} />
          <rect x="16" y="33" width="32" height="15" rx="7.5" fill={c.dark} opacity="0.35" />
          <rect x="20" y="25" width="24" height="13" rx="6.5" fill="#0b1929" />
          <circle cx="27" cy="31.5" r="2.6" fill={c.main} />
          <circle cx="37" cy="31.5" r="2.6" fill={c.main} />
          {/* cílios */}
          <path d="M24.5 27.6l-1.2-1.4M27 27l0-1.7M29.5 27.6l1.2-1.4M34.5 27.6l-1.2-1.4M37 27l0-1.7M39.5 27.6l1.2-1.4" stroke={c.main} strokeWidth="1" strokeLinecap="round" />
          <path d="M28 42c2.4 1.8 5.6 1.8 8 0" stroke="#0b1929" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <>
          {/* antena */}
          <line x1="32" y1="9" x2="32" y2="17" stroke={c.main} strokeWidth="2" />
          <circle cx="32" cy="8" r="3" fill={c.main} />
          {/* orelhas */}
          <rect x="11" y="28" width="5" height="11" rx="2" fill={c.dark} stroke={c.main} strokeWidth="1" />
          <rect x="48" y="28" width="5" height="11" rx="2" fill={c.dark} stroke={c.main} strokeWidth="1" />
          {/* cabeça */}
          <rect x="15" y="17" width="34" height="31" rx="8" fill={c.main} />
          <rect x="15" y="34" width="34" height="14" rx="6" fill={c.dark} opacity="0.35" />
          {/* visor */}
          <rect x="19" y="24" width="26" height="11" rx="5.5" fill="#0b1929" />
          <rect x="23" y="27.5" width="6" height="4" rx="2" fill={c.main} />
          <rect x="35" y="27.5" width="6" height="4" rx="2" fill={c.main} />
          {/* boca/grade */}
          <path d="M25 41h14M28 41v2.5M32 41v2.5M36 41v2.5" stroke="#0b1929" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
