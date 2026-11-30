/** Small drawings of the worked-example looks (inline SVG, so they work offline). */
import type { CaseLook } from '../../../../shared/course.ts';

export function LookArt({ look }: { look: CaseLook }) {
  if (look === 'scene') {
    // a small isometric world: a stage, a shop, people, money flowing, a pinned label
    const box = (x: number, y: number, w: number, h: number, top: string, left: string, right: string) => (
      <g><path d={`M${x} ${y} l${w} ${-w / 2} l${w} ${w / 2} l${-w} ${w / 2} z`} fill={top} /><path d={`M${x} ${y} v${h} l${w} ${w / 2} v${-h} z`} fill={left} /><path d={`M${x + w} ${y + w / 2} v${h} l${w} ${-w / 2} v${-h} z`} fill={right} /></g>
    );
    return (
      <svg className="vs-art" viewBox="0 0 160 90" aria-hidden="true">
        <rect width="160" height="90" fill="#F8F9FA" />
        <path d="M8 66 L80 40 L152 66 L80 88 Z" fill="#fff" stroke="#DCE2EE" />
        {box(26, 46, 14, 12, '#F68D55', '#E9ECF4', '#D5DBE8')}
        {box(98, 40, 12, 20, '#3D6298', '#122359', '#1C2E6B')}
        <circle cx="62" cy="58" r="3" fill="#F6D7B8" /><path d="M59 70 q3 -10 6 0 z" fill="#112F8D" />
        <circle cx="70" cy="60" r="3" fill="#F6D7B8" /><path d="M67 72 q3 -10 6 0 z" fill="#F68D55" />
        <path d="M48 46 q24 -16 50 -6" fill="none" stroke="#F68D55" strokeWidth="1.6" strokeDasharray="3 3" />
        <circle cx="66" cy="38" r="2.6" fill="#FBBF24" /><circle cx="82" cy="37" r="2.6" fill="#FBBF24" />
        <rect x="88" y="16" width="44" height="12" rx="6" fill="#fff" stroke="#122359" /><text x="110" y="25" textAnchor="middle" fontSize="7" fontWeight="700" fill="#122359">Cash in</text>
        <path d="M110 28 v8" stroke="#122359" strokeDasharray="2 2" />
      </svg>
    );
  }
  if (look === 'world3d') {
    const col = (x: number, h: number, c: string, s: string) => (
      <g key={x}><path d={`M${x} ${70 - h} l12 -6 l12 6 l-12 6 z`} fill={s} /><path d={`M${x} ${70 - h} v${h} l12 6 v-${h} z`} fill={c} /><path d={`M${x + 12} ${76 - h} v${h} l12 -6 v-${h} z`} fill={s} opacity=".75" /></g>
    );
    return (
      <svg className="vs-art" viewBox="0 0 160 90" aria-hidden="true">
        <rect width="160" height="90" fill="#F4F6FB" />
        {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${10 + i * 28} 80 L${80 + i * 14} 45`} stroke="#DCE2EE" />)}
        <path d="M20 76 L80 46 L140 76 L80 88 Z" fill="#E9EDF5" />
        {col(42, 22, '#112F8D', '#3D6298')}{col(66, 36, '#112F8D', '#3D6298')}{col(90, 30, '#112F8D', '#3D6298')}{col(114, 48, '#F68D55', '#F9B48C')}
      </svg>
    );
  }
  if (look === 'blocks') {
    const tower = (x: number, n: number, c: string) => Array.from({ length: n }, (_, k) => <rect key={`${x}-${k}`} x={x} y={66 - k * 9} width="16" height="9" fill={c} stroke="#2B2F45" strokeWidth="1" />);
    return (
      <svg className="vs-art" viewBox="0 0 160 90" aria-hidden="true">
        <defs><linearGradient id="sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#7EC8F5" /><stop offset="1" stopColor="#DFF3FD" /></linearGradient></defs>
        <rect width="160" height="90" fill="url(#sky)" />
        <rect x="18" y="12" width="22" height="7" fill="#fff" /><rect x="24" y="7" width="10" height="5" fill="#fff" /><rect x="110" y="16" width="18" height="6" fill="#fff" />
        {tower(34, 3, '#112F8D')}{tower(60, 5, '#112F8D')}{tower(86, 4, '#112F8D')}{tower(112, 6, '#F6B23C')}
        <rect y="75" width="160" height="5" fill="#5FA83F" />{Array.from({ length: 8 }, (_, i) => <rect key={i} x={i * 20} y="80" width="20" height="10" fill={i % 2 ? '#8A6343' : '#7A5536'} />)}
      </svg>
    );
  }
  if (look === 'whiteboard') {
    return (
      <svg className="vs-art" viewBox="0 0 160 90" aria-hidden="true">
        <rect width="160" height="90" fill="#FCFCFA" />
        <path d="M14 22 q1 -2 34 -1 q2 0 1 22 q0 2 -34 1 q-2 -1 -1 -22" fill="none" stroke="#1F2A5A" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M58 32 q14 -2 26 0 M78 26 l7 6 l-7 6" fill="none" stroke="#F68D55" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M94 20 q1 -2 50 -1 q2 0 1 24 q0 2 -50 1 q-2 -1 -1 -24" fill="none" stroke="#1F8A4C" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M22 34 q6 -6 12 0 t12 0" fill="none" stroke="#2457C5" strokeWidth="2" strokeLinecap="round" />
        <path d="M104 34 h12 M122 30 v8 M118 34 h8 M132 34 h6" stroke="#1F2A5A" strokeWidth="2" strokeLinecap="round" />
        <path d="M20 64 h88" stroke="#C93C3C" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 4" />
        <g transform="rotate(-38 128 66)"><rect x="124" y="46" width="8" height="28" rx="2" fill="#2B2F45" /><path d="M124 74 h8 l-4 8 z" fill="#E9E5DA" /></g>
      </svg>
    );
  }
  return (
    <svg className="vs-art" viewBox="0 0 160 90" aria-hidden="true">
      <rect width="160" height="90" fill="#F8F9FA" />
      <rect x="12" y="22" width="40" height="46" rx="8" fill="#fff" stroke="#E2E7F0" /><rect x="12" y="22" width="40" height="5" rx="2" fill="#112F8D" />
      <rect x="62" y="22" width="40" height="46" rx="8" fill="#fff" stroke="#E2E7F0" /><rect x="62" y="22" width="40" height="5" rx="2" fill="#F68D55" />
      <rect x="112" y="22" width="36" height="46" rx="8" fill="#122359" />
      <text x="32" y="52" textAnchor="middle" fontSize="13" fontWeight="800" fill="#112F8D">50</text>
      <text x="82" y="52" textAnchor="middle" fontSize="13" fontWeight="800" fill="#112F8D">32</text>
      <text x="130" y="52" textAnchor="middle" fontSize="13" fontWeight="800" fill="#F68D55">18</text>
      <path d="M53 45 h7 M57 42 l3 3 l-3 3 M103 45 h7 M107 42 l3 3 l-3 3" stroke="#F68D55" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="58" cy="76" r="3" fill="#F68D55" /><path d="M20 76 h110" stroke="#E2E7F0" strokeWidth="2" />
    </svg>
  );
}
