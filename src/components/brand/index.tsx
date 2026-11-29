import { AGENTS, type AgentRole } from '../../domain/pipeline';

/** RacikIlmu mark: a mixing bowl (sand) with two ingredients (coral, slate). */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#122359" />
      <path d="M7 15h18a9 9 0 0 1-18 0z" fill="#E8DED6" />
      <circle cx="20.5" cy="10" r="3.5" fill="#F68D55" />
      <circle cx="12" cy="9.5" r="2" fill="#BEC8DA" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="logo">
      <LogoMark />
      <span className="logo-word">Racik<span>Ilmu</span></span>
    </span>
  );
}

/* ---------- Generative course cover (deterministic per seed) ---------- */
function rng(seed: number) {
  let s = seed * 9301 + 49297;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}
const FILLS = ['#122359', '#112F8D', '#3D6298', '#F68D55', '#E8DED6', '#BEC8DA', '#E9ECF4'];

export function CourseCover({ seed, label, height = 112 }: { seed: number; label?: string; height?: number }) {
  const r = rng(seed);
  const cols = 6; const rows = 2; const size = 40;
  const tiles = Array.from({ length: cols * rows }, (_, i) => {
    const x = (i % cols) * size; const y = Math.floor(i / cols) * size;
    const bg = FILLS[Math.floor(r() * FILLS.length)];
    let fg = FILLS[Math.floor(r() * FILLS.length)];
    if (fg === bg) fg = '#F8F9FA';
    const kind = Math.floor(r() * 5); const rot = Math.floor(r() * 4) * 90;
    return { x, y, bg, fg, kind, rot };
  });
  return (
    <div className="cover" style={{ height }}>
      <svg viewBox={`0 0 ${cols * size} ${rows * size}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {tiles.map((t, i) => (
          <g key={i} transform={`translate(${t.x} ${t.y}) rotate(${t.rot} ${size / 2} ${size / 2})`}>
            <rect width={size} height={size} fill={t.bg} />
            {t.kind === 0 && <path d={`M0 0 A${size} ${size} 0 0 1 ${size} ${size} L0 ${size} Z`} fill={t.fg} />}
            {t.kind === 1 && <circle cx={size / 2} cy={size / 2} r={size / 3.2} fill={t.fg} />}
            {t.kind === 2 && <path d={`M0 ${size} A${size / 2} ${size / 2} 0 0 1 ${size} ${size} Z`} fill={t.fg} />}
            {t.kind === 3 && <path d={`M0 0 L${size} ${size} L0 ${size} Z`} fill={t.fg} />}
            {t.kind === 4 && <rect x={size / 4} y={size / 4} width={size / 2} height={size / 2} rx={4} fill={t.fg} />}
          </g>
        ))}
      </svg>
      {label && <span className="cover-label">{label}</span>}
    </div>
  );
}

/* ---------- Specialist agent monogram ---------- */
export function AgentMark({ agent, size = 28 }: { agent: AgentRole; size?: number }) {
  return (
    <span className="agent-mark" style={{ width: size, height: size, background: AGENTS[agent].color, fontSize: size * 0.42 }} aria-hidden="true">
      {agent[0]}
    </span>
  );
}
