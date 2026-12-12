import type { CSSProperties } from "react"
import GenerationActivity from "./GenerationActivity"
import styles from "./WorkspaceGeneration.module.css"

export default function ModelLoading({
  status = "loading",
}: {
  status?: "loading" | "generating" | "queued"
}) {
  return (
    <div className={styles.loadingStage} role="status" aria-live="polite">
      <div className={styles.magicAura} aria-hidden="true" />
      <div className={styles.magicRing} aria-hidden="true" />
      <div className={styles.magicRingOuter} aria-hidden="true" />
      <div className={styles.sparkField} aria-hidden="true">
        {Array.from({ length: 36 }, (_, index) => (
          <i
            key={index}
            className={styles.spark}
            style={
              {
                "--spark-x": `${(index * 37) % 100}%`,
                "--spark-y": `${(index * 61) % 100}%`,
                "--spark-delay": `${-index * 0.37}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className={styles.loadingSculpture}>
        <GenerationActivity
          status={status === "queued" ? "queued" : "generating"}
        />
      </div>
      <div className={styles.loadingCaption}>
        <p className="text-sm font-medium">
          {status === "queued"
            ? "Your creation is next in line"
            : "A little magic, taking shape"}
        </p>
        <p className="text-xs text-muted-foreground">
          {status === "loading"
            ? "Preparing your 3D model…"
            : status === "queued"
              ? "Waiting for a little room to create…"
              : "Generating your 3D model…"}
        </p>
      </div>
    </div>
  )
}
