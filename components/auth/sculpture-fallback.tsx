// A small, code-native illustration remains visible until WebGL has rendered.
export function SculptureFallback() {
  return (
    <svg viewBox="0 0 600 520" className="size-full" aria-hidden="true">
      <ellipse
        cx="300"
        cy="446"
        rx="125"
        ry="12"
        className="fill-foreground/5"
      />
      <g fill="none" strokeLinecap="round" transform="rotate(-24 300 250)">
        <path
          d="M 300 130 C 455 80 470 320 340 344 C 210 368 120 170 212 129 C 302 88 428 310 333 366 C 238 422 133 296 189 209 C 245 122 412 135 413 239 C 414 343 211 374 190 265 C 169 156 284 91 300 130 Z"
          className="stroke-primary"
          strokeWidth="53"
        />
        <path
          d="M 300 130 C 455 80 470 320 340 344 C 210 368 120 170 212 129"
          className="stroke-background/25"
          strokeWidth="14"
          transform="translate(-7 -9)"
        />
        <g
          style={{ stroke: "light-dark(var(--chart-2), var(--chart-3))" }}
          strokeWidth="1.5"
        >
          {Array.from({ length: 17 }, (_, i) => (
            <ellipse
              key={i}
              cx={348 + 52 * Math.sin(i * 0.16)}
              cy={134 + i * 11}
              rx={28}
              ry={11}
              transform={`rotate(${i * 5 - 35} ${348 + 52 * Math.sin(i * 0.16)} ${134 + i * 11})`}
            />
          ))}
        </g>
      </g>
    </svg>
  )
}
