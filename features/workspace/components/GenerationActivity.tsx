import type { CSSProperties } from "react"

import styles from "./WorkspaceGeneration.module.css"

// A deterministic point cloud keeps animation phases stable during live updates.
const particles = Array.from({ length: 320 }, (_, index) => {
  const ring = Math.floor(index / 10)
  const angle = (ring / 32) * Math.PI * 2
  const tube = ((index % 10) / 10) * Math.PI * 2
  const radius = 57 + 23 * Math.cos(tube)
  const x = radius * Math.cos(angle)
  const y = radius * Math.sin(angle)
  const z = 23 * Math.sin(tube)
  return {
    "--x": `${x.toFixed(2)}px`,
    "--y": `${y.toFixed(2)}px`,
    "--z": `${z.toFixed(2)}px`,
    "--scatter-x": `${(x * 1.65).toFixed(2)}px`,
    "--scatter-y": `${(y * 1.65).toFixed(2)}px`,
    "--scatter-z": `${(z * 3).toFixed(2)}px`,
    "--delay": `${(ring / 32) * 1.4 - 6}s`,
    "--dot-opacity": (0.45 + ((z + 23) / 46) * 0.55).toFixed(2),
  } as CSSProperties
})

export default function GenerationActivity({
  status,
}: {
  status: "queued" | "generating"
}) {
  return (
    <div className={styles.activity} aria-hidden="true">
      {status === "queued" ? (
        <svg
          viewBox="0 0 320 240"
          className={styles.queueScene}
          focusable="false"
        >
          <path
            d="m28 156 34-20h230l-34 20Z"
            fill="var(--muted)"
            fillOpacity=".55"
          />
          <path
            d="M28 156h230l34-20M28 164h230l34-20"
            fill="none"
            stroke="var(--border)"
          />
          <path
            d="M40 151h216"
            fill="none"
            stroke="var(--primary)"
            strokeOpacity=".45"
            strokeDasharray="2 10"
            className={styles.queueTrack}
          />
          {[64, 128, 192, 256].map((x) => (
            <path
              key={x}
              d={`m${x} 135 20 11-20 11-20-11Z`}
              fill="none"
              stroke="var(--muted-foreground)"
              strokeOpacity=".2"
            />
          ))}
          {Array.from({ length: 6 }, (_, index) => (
            <g
              key={index}
              className={styles.queueBox}
              style={{ animationDelay: `${-index}s` }}
            >
              <ellipse
                cx="0"
                cy="149"
                rx="17"
                ry="4"
                fill="var(--foreground)"
                opacity=".06"
              />
              <g className={styles.queueFloat}>
                <path d="m0 90 20 11-20 11-20-11Z" fill="var(--primary)" />
                <path
                  d="m-20 101 20 11v28l-20-11Z"
                  fill="var(--primary)"
                  fillOpacity=".6"
                />
                <path
                  d="m0 112 20-11v28L0 140Z"
                  fill="var(--secondary)"
                  fillOpacity=".75"
                />
                <path
                  d="m0 90 20 11v28L0 140l-20-11v-28Zm-20 11 20 11 20-11M0 112v28"
                  fill="none"
                  stroke="var(--foreground)"
                  strokeOpacity=".18"
                  strokeLinejoin="round"
                />
                <path
                  d="m-8 98 16 9v8"
                  fill="none"
                  stroke="var(--primary-foreground)"
                  strokeOpacity=".3"
                />
              </g>
            </g>
          ))}
          <path
            d="M40 88v-9h16m208 0h16v9M40 171v9h16m208 0h16v-9"
            fill="none"
            stroke="var(--primary)"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity=".65"
          />
        </svg>
      ) : (
        <>
          <div className={styles.particleHalo} />
          <div className={styles.particleStage}>
            <div className={styles.particleSculpture}>
              {particles.map((style, index) => (
                <span key={index} className={styles.modelDot} style={style} />
              ))}
            </div>
          </div>
          <div className={styles.particleFloor} />
        </>
      )}
    </div>
  )
}
