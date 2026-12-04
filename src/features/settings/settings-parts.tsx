import { ACCENT_THEMES, cn, type AccentTheme } from '@/design'

import type { ReactNode } from 'react'

/** Small layout pieces for the Settings cards; each mirrors a block of the prototype. */

export function Card({
  title,
  aside,
  footer,
  children,
}: {
  readonly title: string
  readonly aside?: ReactNode
  readonly footer?: ReactNode
  readonly children: ReactNode
}) {
  return (
    <section className="card min-w-0" aria-label={title}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-[18px]">
        <h2 className="text-[14.5px] font-semibold">{title}</h2>
        {aside}
      </div>
      <div className="px-4 pt-3 pb-4 sm:px-[18px]">{children}</div>
      {footer === undefined ? null : (
        <div className="flex flex-wrap gap-2 border-t px-4 py-3 sm:px-[18px]">{footer}</div>
      )}
    </section>
  )
}

export function StatusPill({
  ok,
  children,
}: {
  readonly ok: boolean
  readonly children: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs whitespace-nowrap',
        ok ? 'text-success' : 'text-muted-foreground',
      )}
    >
      {ok ? <span className="size-1.5 rounded-full bg-current" aria-hidden="true" /> : null}
      {children}
    </span>
  )
}

export function Field({
  label,
  note,
  htmlFor,
  children,
}: {
  readonly label: string
  readonly note?: string | undefined
  readonly htmlFor: string
  readonly children: ReactNode
}) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
        {note === undefined ? null : <span className="ml-1.5 font-normal text-faint">{note}</span>}
      </label>
      {children}
    </div>
  )
}

export function Row({
  title,
  hint,
  children,
}: {
  readonly title: string
  readonly hint: string
  readonly children: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t py-3.5 first:border-t-0 first:pt-1">
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        <div className="max-w-[52ch] text-[12.5px] text-muted-foreground">{hint}</div>
      </div>
      {children}
    </div>
  )
}

export interface SegOption<T extends string> {
  readonly value: T
  readonly label: string
}

export function Seg<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string
  readonly value: T
  readonly options: readonly SegOption<T>[]
  readonly onChange: (next: T) => void
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full flex-wrap gap-0.5 rounded-md border bg-muted p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => {
            onChange(o.value)
          }}
          className={cn(
            'min-h-11 cursor-pointer rounded px-3 text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8',
            value === o.value && 'bg-card text-foreground shadow-[0_0_0_1px_var(--border)]',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Each accent's swatch: its light-mode brand colour, fixed so the picker shows all five at once. */
const ACCENT_SWATCH: Readonly<Record<AccentTheme, string>> = {
  green: 'var(--swatch-green)',
  blue: 'var(--swatch-blue)',
  violet: 'var(--swatch-violet)',
  amber: 'var(--swatch-amber)',
  rose: 'var(--swatch-rose)',
}

const ACCENT_LABEL: Readonly<Record<AccentTheme, string>> = {
  green: 'Green',
  blue: 'Blue',
  violet: 'Violet',
  amber: 'Amber',
  rose: 'Rose',
}

export function AccentPicker({
  value,
  onChange,
}: {
  readonly value: AccentTheme
  readonly onChange: (next: AccentTheme) => void
}) {
  return (
    <div role="group" aria-label="Accent" className="flex items-center gap-1.5">
      {ACCENT_THEMES.map((accent) => (
        <button
          key={accent}
          type="button"
          aria-label={ACCENT_LABEL[accent]}
          title={ACCENT_LABEL[accent]}
          aria-pressed={value === accent}
          onClick={() => {
            onChange(accent)
          }}
          className={cn(
            'grid size-8 cursor-pointer place-items-center rounded-full ring-offset-2 ring-offset-card transition-shadow',
            value === accent ? 'ring-2 ring-foreground' : 'hover:ring-2 hover:ring-border',
          )}
        >
          <span
            aria-hidden="true"
            className="size-6 rounded-full"
            style={{ backgroundColor: ACCENT_SWATCH[accent] }}
          />
        </button>
      ))}
    </div>
  )
}
