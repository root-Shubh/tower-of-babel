/**
 * The study, drawn as SVG (SVTOB-85): a night window looking out on the Tower, whose lit
 * windows grow with the floors explored, above a desk with a lamp, an open book and
 * shelves. Everything is drawn locally.
 */
export function StudyScene({ explored, total }: { explored: number; total: number }) {
  const storeys = 12;
  const lit = explored === 0 ? 0 : Math.max(1, Math.round((explored / total) * storeys));
  return (
    <svg
      className="study"
      viewBox="0 0 360 220"
      role="img"
      aria-label={`Your study. Through the window, the Tower: ${explored} of ${total} floors explored.`}
    >
      <rect width="360" height="220" fill="#33261c" />
      {/* panelled wall */}
      {[0, 60, 120, 180, 240, 300].map((x) => (
        <rect key={x} x={x + 4} y="6" width="52" height="150" rx="3" fill="#3d2d21" />
      ))}

      {/* arched window with night sky */}
      <path d="M118 160 V70 a62 62 0 0 1 124 0 V160 Z" fill="#18233f" />
      <circle cx="214" cy="44" r="11" fill="#f3e7c4" />
      <circle cx="219" cy="40" r="10" fill="#18233f" />
      {[
        [136, 62],
        [150, 38],
        [168, 22],
        [227, 78],
        [135, 100],
        [229, 112],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4" fill="#fff" />
      ))}
      {Array.from({ length: storeys }, (_, i) => {
        const width = 56 - i * 3;
        const y = 150 - i * 9;
        return (
          <g key={i}>
            <rect x={180 - width / 2} y={y} width={width} height="8" fill="#7a6a58" />
            <rect
              className={i < lit ? "study__lit" : undefined}
              x="177"
              y={y + 2}
              width="6"
              height="4"
              fill={i < lit ? "#ffc861" : "#2b2530"}
            />
          </g>
        );
      })}
      <path
        d="M118 160 V70 a62 62 0 0 1 124 0 V160 M180 8 V30 M118 96 H152 M208 96 H242"
        fill="none"
        stroke="#a57c4c"
        strokeWidth="6"
      />

      {/* bookshelves */}
      {[14, 262].map((x) => (
        <g key={x}>
          {[58, 108].map((y) => (
            <g key={y}>
              {["#9c4f4f", "#4f7a5a", "#3d6b8c", "#c08a3e", "#6b5b8f", "#7a7a3d", "#8a5a2b"].map(
                (colour, i) => (
                  <rect
                    key={colour}
                    x={x + i * 12}
                    y={y - 30 - (i % 3) * 4}
                    width="10"
                    height={30 + (i % 3) * 4}
                    rx="1.5"
                    fill={colour}
                  />
                ),
              )}
              <rect x={x - 4} y={y} width="92" height="5" fill="#a57c4c" />
            </g>
          ))}
        </g>
      ))}

      {/* lamp glow, desk, lamp and open book */}
      <path d="M58 138 L20 184 H112 L74 138 Z" fill="#ffc861" opacity="0.18" />
      <rect y="180" width="360" height="40" fill="#6b4a2d" />
      <rect y="180" width="360" height="5" fill="#8d6640" />
      <path d="M50 140 L82 140 L74 122 H58 Z" fill="#c08a3e" />
      <path d="M66 140 V178 M52 180 H80" stroke="#c9b38a" strokeWidth="4" />
      <path
        d="M140 184 Q160 170 180 182 Q200 170 220 184 L222 198 Q200 188 180 198 Q160 188 138 198 Z"
        fill="#efe4c8"
      />
      <path
        d="M180 182 V198 M150 186 L170 187 M190 187 L210 186"
        stroke="#8d7a5a"
        strokeWidth="1.5"
      />
      <path d="M268 176 q26 -8 52 0 v14 q-26 -8 -52 0 Z" fill="#d9c9a3" />
      <path d="M278 181 l10 3 l9 -5 l12 4" fill="none" stroke="#9c4f4f" strokeWidth="1.5" />
    </svg>
  );
}
