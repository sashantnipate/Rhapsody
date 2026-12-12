"use client"

import type { ReactNode } from "react"
import { Dialog } from "@base-ui/react/dialog"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import styles from "./ModelControls.module.css"

export default function AppearanceDrawerContent({
  children,
}: {
  children: ReactNode
}) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className={styles.backdrop} />
      <Dialog.Popup className={styles.drawer}>
        {children}
        <Dialog.Close
          render={
            <Button
              variant="secondary"
              size="icon-sm"
              className="absolute top-4 right-4"
            />
          }
        >
          <X data-icon="inline-start" aria-hidden="true" />
          <span className="sr-only">Close</span>
        </Dialog.Close>
      </Dialog.Popup>
    </Dialog.Portal>
  )
}
