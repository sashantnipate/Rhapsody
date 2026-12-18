"use client"

import { useId } from "react"
import { Lightbulb, LightbulbOff, Pencil, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import {
  defaultModelRenderSettings,
  type ModelRenderSettings,
} from "./settings"
import styles from "./ModelControls.module.css"
import AppearanceDrawerContent from "./AppearanceDrawerContent"

const controls = [
  {
    key: "lightIntensity",
    label: "Light intensity",
    min: 0,
    max: 3,
    hint: "Adjust the scene light and glow. 100% is the default.",
  },
  {
    key: "roughness",
    label: "Roughness adjustment",
    min: -1,
    max: 1,
    hint: "Lower for a polished surface; higher for a matte finish.",
  },
  {
    key: "metalness",
    label: "Metallic adjustment",
    min: -1,
    max: 1,
    hint: "Adjust the metallic response of the generated material.",
  },
  {
    key: "opacity",
    label: "Opacity",
    min: 0,
    max: 1,
    hint: "Fades the entire model.",
  },
  {
    key: "exposure",
    label: "Exposure",
    min: 0.1,
    max: 3,
    hint: "Adjust the brightness of the preview.",
  },
  {
    key: "environment",
    label: "Environment lighting",
    min: 0,
    max: 3,
    hint: "Adjust the strength of lighting and reflections.",
  },
] as const

export default function ModelControls({
  disabled,
  lightingMessage,
  settings,
  onChange,
}: {
  disabled: boolean
  lightingMessage: string
  settings: ModelRenderSettings
  onChange: (settings: ModelRenderSettings) => void
}) {
  const id = useId()
  return (
    <Sheet>
      <SheetTrigger disabled={disabled} render={<Button variant="outline" />}>
        <Pencil data-icon="inline-start" /> Edit
      </SheetTrigger>
      <AppearanceDrawerContent>
        <SheetHeader className="shrink-0 pr-14">
          <SheetTitle>Edit appearance</SheetTitle>
          <SheetDescription>
            Preview changes instantly. Edits last while this workspace is open
            and are not included in the downloaded GLB.
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-2">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${id}-tint`}>Base color tint</FieldLabel>
              <Input
                id={`${id}-tint`}
                type="color"
                value={settings.tint}
                onChange={(event) =>
                  onChange({ ...settings, tint: event.target.value })
                }
              />
              <FieldDescription>
                Tints the existing texture. White keeps its original colors.
              </FieldDescription>
            </Field>
            <Field orientation="horizontal">
              <Checkbox
                id={`${id}-texture-transparency`}
                checked={settings.textureTransparency}
                onCheckedChange={(checked) =>
                  onChange({ ...settings, textureTransparency: checked })
                }
                aria-describedby={`${id}-texture-transparency-hint`}
              />
              <FieldContent>
                <FieldLabel htmlFor={`${id}-texture-transparency`}>
                  Glass transparency
                </FieldLabel>
                <FieldDescription id={`${id}-texture-transparency-hint`}>
                  Show transparent areas from the model’s texture.
                </FieldDescription>
              </FieldContent>
            </Field>
            <Field orientation="horizontal">
              <Button
                type="button"
                id={`${id}-lighting`}
                size="icon"
                variant={settings.imageLighting ? "default" : "outline"}
                aria-label="Original image lighting"
                aria-pressed={settings.imageLighting}
                aria-describedby={`${id}-lighting-hint`}
                onClick={() =>
                  onChange({
                    ...settings,
                    imageLighting: !settings.imageLighting,
                  })
                }
              >
                {settings.imageLighting ? (
                  <Lightbulb aria-hidden="true" />
                ) : (
                  <LightbulbOff aria-hidden="true" />
                )}
              </Button>
              <FieldContent>
                <FieldLabel htmlFor={`${id}-lighting`}>
                  Original image lighting
                </FieldLabel>
                <FieldDescription id={`${id}-lighting-hint`} role="status">
                  {settings.imageLighting
                    ? lightingMessage || "Matching lights to the model…"
                    : "Estimate glow and nearby lighting from the input image."}
                </FieldDescription>
              </FieldContent>
            </Field>
            {controls
              .filter(
                ({ key }) => key !== "lightIntensity" || settings.imageLighting
              )
              .map(({ key, label, min, max, hint }) => (
                <Field key={key}>
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel id={`${id}-${key}`}>{label}</FieldLabel>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {key === "lightIntensity"
                        ? `${Math.round(settings[key] * 100)}%`
                        : settings[key].toFixed(2)}
                    </span>
                  </div>
                  <Slider
                    className={styles.slider}
                    aria-labelledby={`${id}-${key}`}
                    aria-describedby={`${id}-${key}-hint`}
                    min={min}
                    max={max}
                    step={0.01}
                    value={[settings[key]]}
                    onValueChange={(value) =>
                      onChange({
                        ...settings,
                        [key]: Array.isArray(value) ? value[0] : value,
                      })
                    }
                  />
                  <FieldDescription id={`${id}-${key}-hint`}>
                    {hint}
                  </FieldDescription>
                </Field>
              ))}
          </FieldGroup>
        </div>
        <SheetFooter className="shrink-0">
          <Button
            variant="outline"
            onClick={() => onChange({ ...defaultModelRenderSettings })}
          >
            <RotateCcw data-icon="inline-start" /> Reset appearance
          </Button>
        </SheetFooter>
      </AppearanceDrawerContent>
    </Sheet>
  )
}
