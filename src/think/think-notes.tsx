import { type CSSProperties } from 'react'

import { useThinkNotes } from './notes'

/**
 * Sage's notes on a Think reveal, one quote per candidate, edged in its hue. Renders
 * nothing outside a reveal, so the coach panel can mount it unconditionally.
 */
export function ThinkNotes() {
  const notes = useThinkNotes()
  if (notes.length === 0) return null
  return (
    <section
      aria-label="Sage’s notes on your candidates"
      data-slot="think-notes"
      className="grid max-h-[55%] shrink-0 gap-2 overflow-auto border-b px-4 py-3"
    >
      {notes.map((note) => (
        <article
          key={note.letter}
          style={{ '--c': `var(--${note.kind})` } as CSSProperties}
          className="relative rounded-lg bg-muted py-2.5 pr-3 pl-4 text-[13px] leading-relaxed before:absolute before:top-2.5 before:bottom-2.5 before:left-0 before:w-0.5 before:rounded-full before:bg-(--c)"
        >
          <header className="mb-1.5 flex items-center gap-2">
            <span className="inline-grid size-5 shrink-0 place-items-center rounded-[5px] bg-(--c) font-mono text-[11px] leading-none font-semibold text-background">
              {note.letter}
            </span>
            <span className="font-mono text-[13.5px] font-semibold">{note.san}</span>
            <span className="ml-auto font-mono text-[12.5px] font-medium text-muted-foreground tabular-nums">
              {note.evalText}
            </span>
          </header>
          <p className="m-0">{note.text}</p>
          <p className="m-0 mt-1.5 text-[11.5px] text-faint">Engine summary.</p>
        </article>
      ))}
    </section>
  )
}
