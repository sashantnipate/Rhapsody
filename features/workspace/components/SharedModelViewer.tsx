"use client"

import dynamic from "next/dynamic"
import Image from "next/image"
import { useState } from "react"

import ModelLoading from "./ModelLoading"

const ModelViewer = dynamic(() => import("./ModelViewer"), {
  ssr: false,
  loading: () => <ModelLoading />,
})

export default function SharedModelViewer({
  url,
  thumbnailUrl,
}: {
  url: string
  thumbnailUrl: string
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  return (
    <div className="relative flex min-h-0 flex-1">
      <ModelViewer key={url} url={url} showDownloadHint={false} />
      {failedUrl !== thumbnailUrl && (
        <Image
          src={thumbnailUrl}
          alt="Input image used to generate this model"
          width={256}
          height={256}
          unoptimized
          draggable={false}
          onError={() => setFailedUrl(thumbnailUrl)}
          className="pointer-events-none absolute top-3 right-3 size-[clamp(6rem,28vmin,16rem)] rounded-xl border bg-background/90 object-contain p-1 shadow-sm"
        />
      )}
    </div>
  )
}
