"use client"

import dynamic from "next/dynamic"

import ModelLoading from "./ModelLoading"

const ModelViewer = dynamic(() => import("./ModelViewer"), {
  ssr: false,
  loading: () => <ModelLoading />,
})

export default function SharedModelViewer({ url }: { url: string }) {
  return <ModelViewer url={url} showDownloadHint={false} />
}
