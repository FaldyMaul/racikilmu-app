/** The assistant's character: a small round helper with a sparkle (original drawing, brand colours). */
export function Mascot({ size = 56, talking }: { size?: number; talking?: boolean }) {
  return (
    <svg className={`mascot${talking ? ' mascot--talk' : ''}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="mascot-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1C3FA8" /><stop offset="1" stopColor="#122359" /></linearGradient>
      </defs>
      {/* antenna with a sparkle */}
      <path d="M32 13 V7" stroke="#F68D55" strokeWidth="3" strokeLinecap="round" />
      <path className="mascot-spark" d="M32 1.5 L33.6 5 L37 6.5 L33.6 8 L32 11.5 L30.4 8 L27 6.5 L30.4 5 Z" fill="#F68D55" />
      {/* head */}
      <rect x="9" y="12" width="46" height="40" rx="18" fill="url(#mascot-body)" />
      {/* face screen */}
      <rect x="15" y="19" width="34" height="25" rx="12" fill="#F8F9FA" />
      <g className="mascot-eyes">
        <ellipse cx="25.5" cy="29" rx="3" ry="3.6" fill="#122359" />
        <ellipse cx="38.5" cy="29" rx="3" ry="3.6" fill="#122359" />
      </g>
      <circle cx="21" cy="35" r="2.2" fill="#F68D55" opacity=".55" />
      <circle cx="43" cy="35" r="2.2" fill="#F68D55" opacity=".55" />
      <path className="mascot-mouth" d="M27 36 Q32 40.5 37 36" stroke="#122359" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {/* ears */}
      <rect x="4" y="27" width="6" height="12" rx="3" fill="#F68D55" />
      <rect x="54" y="27" width="6" height="12" rx="3" fill="#F68D55" />
    </svg>
  );
}
