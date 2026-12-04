import type { Arrow, Color, Square } from '@/domain'

import { screenColumn, screenRow } from './placement'

export interface BoardArrowsProps {
  arrows: readonly Arrow[]
  orientation: Color
  /** Kept for callers that render two boards on one screen; arrows no longer use ids. */
  idPrefix?: string
}

/** Centre of a square in the 8×8 user-space the overlay draws in. */
const centre = (square: Square, orientation: Color): [number, number] => [
  screenColumn(square, orientation) + 0.5,
  screenRow(square, orientation) + 0.5,
]

/** Geometry from `prototype/redesign.html` (`drawArrows`), in square units. */
const SHAFT = 0.15
const HEAD_HALF_WIDTH = 0.3
const HEAD_LENGTH = 0.36
const TAIL_INSET = 0.18
const LABEL_RADIUS = 0.2

/**
 * Arrows over the board: engine lines, threats, Sage's pointers and Think's
 * lettered candidates.
 *
 * Each arrow is a shaft plus a polygon head rather than an SVG marker, so a faint
 * or dashed arrow fades as one shape and the head never outgrows a thin shaft.
 *
 * `aria-hidden` because an arrow is a restatement of something the surrounding
 * screen has already written in prose — a screen reader hearing "line" 64 times
 * would be worse off, not better.
 */
export function BoardArrows({ arrows, orientation }: BoardArrowsProps) {
  if (arrows.length === 0) return null

  return (
    <svg className="vb-arrows" viewBox="0 0 8 8" aria-hidden="true">
      {arrows.map((arrow) => {
        const [x1, y1] = centre(arrow.from, orientation)
        const [x2, y2] = centre(arrow.to, orientation)
        const length = Math.hypot(x2 - x1, y2 - y1)
        if (length === 0) return null
        const ux = (x2 - x1) / length
        const uy = (y2 - y1) / length
        const sx = x1 + ux * TAIL_INSET
        const sy = y1 + uy * TAIL_INSET
        // Where the head's base sits; the shaft stops there so the two never overlap.
        const bx = x2 - ux * (HEAD_LENGTH + 0.02)
        const by = y2 - uy * (HEAD_LENGTH + 0.02)
        const tip = `${String(x2 - ux * 0.02)},${String(y2 - uy * 0.02)}`
        const left = `${String(bx - uy * HEAD_HALF_WIDTH)},${String(by + ux * HEAD_HALF_WIDTH)}`
        const right = `${String(bx + uy * HEAD_HALF_WIDTH)},${String(by - ux * HEAD_HALF_WIDTH)}`
        const lx = sx + ux * 0.05
        const ly = sy + uy * 0.05
        return (
          <g
            key={`${arrow.from}${arrow.to}${arrow.kind}`}
            className="vb-arrow-g"
            data-kind={arrow.kind}
            data-faint={arrow.faint === true ? '' : undefined}
          >
            <line
              className="vb-arrow"
              data-kind={arrow.kind}
              x1={sx}
              y1={sy}
              x2={bx}
              y2={by}
              strokeWidth={SHAFT}
              strokeDasharray={arrow.dashed === true ? '0.22 0.14' : undefined}
            />
            <polygon
              className="vb-head"
              data-kind={arrow.kind}
              points={`${tip} ${left} ${right}`}
            />
            {arrow.label === undefined ? null : (
              <g className="vb-arrow-label">
                <circle cx={lx} cy={ly} r={LABEL_RADIUS} />
                <text x={lx} y={ly + 0.075} textAnchor="middle">
                  {arrow.label}
                </text>
              </g>
            )}
          </g>
        )
      })}
    </svg>
  )
}
