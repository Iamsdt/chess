import { cn } from '@/design'

import type { CSSProperties, ReactNode } from 'react'

/** The candidate hues a tile's top edge can carry, plus the blunder red for strikes. */
export type TileTone = 'cand-a' | 'cand-b' | 'cand-c' | 'cand-d' | 'q-blunder'

export interface TileProps {
  readonly label: string
  readonly value: ReactNode
  readonly sub?: ReactNode
  readonly tone?: TileTone
  readonly className?: string
}

/**
 * A number with its name: the prototype's `.tile`. A two-pixel hue on the top edge, a label
 * in small mono capitals, the figure in mono with tabular numerals so a ticking clock or a
 * climbing score does not jitter, and one line of context under it.
 */
export function Tile({ label, value, sub, tone, className }: TileProps) {
  const style = (tone === undefined ? {} : { '--c': `var(--${tone})` }) as CSSProperties
  return (
    <div
      style={style}
      className={cn(
        'relative flex min-w-0 flex-col gap-1 overflow-hidden rounded-lg border bg-frame px-3.5 pt-3.5 pb-3 before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-(--c,var(--border))',
        className,
      )}
    >
      <span className="font-mono text-[11px] leading-none font-medium tracking-[0.1em] text-muted-foreground uppercase">
        {label}
      </span>
      <span className="mt-1.5 font-mono text-[28px] leading-[1.1] font-medium tracking-tight tabular-nums">
        {value}
      </span>
      {sub === undefined ? null : (
        <span className="text-[12.5px] text-muted-foreground">{sub}</span>
      )}
    </div>
  )
}
