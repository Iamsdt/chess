import { Brain, Eye, PanelRightClose, SquarePen } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { Button, cn, SimpleTooltip, TooltipProvider } from '@/design'
import type { CoachContext, CoachPositionAttachment, Fen, Timestamp } from '@/domain'

import { describeLayers, type ContextLayerId } from '../context/layers'
import { defaultModeFor, MODE_INFO } from '../modes'
import { useCoach, type CoachThreadStore } from '../use-coach'

import { CoachComposer } from './coach-composer'
import { CoachMarkdown } from './coach-markdown'
import { CoachThread } from './coach-thread'
import { MemorySheet } from './memory-sheet'
import { PositionPreview } from './position-preview'
import { ThreadHistory } from './thread-history'

import type { CoachPort } from '../port'
import type { ReactNode } from 'react'

/**
 * Everything inside the Sage panel (prototype `redesign.html`, "Sage panel").
 *
 * The shell owns whether the panel is a column, an overlay or closed, and mounts this as the
 * contents. Per screen it shows an intro written for that screen, a "Looking at" mini-board
 * when the screen has a position, "Try asking" questions and the composer. Nothing in it is
 * scripted: replies come from the port, and the port is the learner's own model or a plain
 * "no model connected" answer.
 */

/** The context minus the two switches the composer itself owns. */
export type CoachContextBase = Omit<CoachContext, 'spoilerGuard' | 'allowEngineLines'>

export interface CoachPanelLook {
  readonly fen: Fen
  readonly label: string
  /** Which side is at the bottom; the screen's own board orientation. Defaults to White. */
  readonly orientation?: 'white' | 'black' | undefined
}

export interface CoachPanelProps {
  readonly port: CoachPort
  readonly context: CoachContextBase
  /** Where chats are kept; the browser's database in the app. Left out, chats last a session. */
  readonly store?: CoachThreadStore | undefined
  /** The line under Sage's name. */
  readonly ctx?: string | undefined
  /** Sage's opening message for this screen, and a quieter second paragraph. */
  readonly intro?: string | undefined
  readonly introNote?: string | undefined
  readonly tries?: readonly string[] | undefined
  /** The position Sage is looking at, drawn small under the intro. */
  readonly look?: CoachPanelLook | undefined
  /** False while no model is connected: the header says so and links to Settings. */
  readonly connected?: boolean | undefined
  readonly settingsHref?: string | undefined
  /** Forget one memory layer ("What Sage sees" → Clear). Session is handled here. */
  readonly onClearLayer?: ((layer: Exclude<ContextLayerId, 'session'>) => void) | undefined
  readonly renderAttachment?: ((attachment: CoachPositionAttachment) => ReactNode) | undefined
  /** Rendered only when given, because the shell owns whether the panel can be closed. */
  readonly onClose?: (() => void) | undefined
  readonly loading?: boolean | undefined
  readonly defaultSpoilerGuard?: boolean | undefined
  readonly defaultAllowEngineLines?: boolean | undefined
  readonly now?: (() => Timestamp) | undefined
  readonly locale?: string | undefined
  readonly className?: string
  /**
   * Rendered above the thread: what a screen wants Sage to show beside its board right
   * now, such as Think's per-candidate notes. Not part of the conversation.
   */
  readonly pinned?: ReactNode
}

function SageDot({ large = false }: { readonly large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center rounded-lg bg-primary text-reward',
        large ? 'size-9' : 'mt-0.5 size-6',
      )}
    >
      <Brain className={large ? 'size-4.5' : 'size-3.5'} />
    </span>
  )
}

function IntroBubble({
  intro,
  note,
}: {
  readonly intro: string
  readonly note?: string | undefined
}) {
  return (
    <div className="flex gap-3" data-slot="coach-intro">
      <SageDot />
      <div className="min-w-0 flex-1 rounded-xl border bg-card px-3.5 py-3 text-[13.5px] leading-relaxed">
        <p>{intro}</p>
        {note === undefined ? null : <p className="mt-2 text-muted-foreground">{note}</p>}
      </div>
    </div>
  )
}

function LookingAt({ look }: { readonly look: CoachPanelLook }) {
  const whiteToMove = look.fen.split(' ')[1] !== 'b'
  const attachment: CoachPositionAttachment = {
    kind: 'position',
    fen: look.fen,
    orientation: look.orientation ?? 'white',
    highlight: [],
    focus: [],
    arrows: [],
  }
  return (
    <div
      className="ml-9 flex items-center gap-3 rounded-xl border bg-muted/40 p-2"
      data-slot="coach-looking-at"
    >
      <div className="w-24 shrink-0 overflow-hidden rounded-md shadow-[0_0_0_1px_var(--border)]">
        <PositionPreview attachment={attachment} />
      </div>
      <div className="min-w-0 text-xs">
        <b className="label block text-[10.5px]">Looking at</b>
        <span className="mt-0.5 block truncate text-[13px] font-medium text-foreground">
          {look.label}
        </span>
        <span className="mt-1.5 inline-flex items-center gap-1.5 text-muted-foreground">
          <span
            aria-hidden="true"
            className={cn(
              'size-2.5 rounded-full ring-1 ring-border',
              whiteToMove ? 'bg-white' : 'bg-black',
            )}
          />
          {whiteToMove ? 'White' : 'Black'} to move
        </span>
      </div>
    </div>
  )
}

function TryAsking({
  tries,
  onAsk,
  disabled,
}: {
  readonly tries: readonly string[]
  readonly onAsk: (text: string) => void
  readonly disabled: boolean
}) {
  if (tries.length === 0) return null
  return (
    <div className="shrink-0 px-4 pt-1 pb-3" data-slot="coach-try">
      <div className="mb-2 text-xs text-muted-foreground">Try asking</div>
      {tries.map((text) => (
        <button
          key={text}
          type="button"
          disabled={disabled}
          onClick={() => {
            onAsk(text)
          }}
          className="block w-full cursor-pointer rounded-lg border bg-card px-3.5 py-2.5 text-left text-[13px] font-medium transition-colors not-first-of-type:mt-2 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export function CoachPanel({
  port,
  context,
  store,
  ctx,
  intro,
  introNote,
  tries = [],
  look,
  connected = true,
  settingsHref = '/settings#coach',
  onClearLayer,
  renderAttachment,
  onClose,
  loading = false,
  defaultSpoilerGuard = true,
  defaultAllowEngineLines = false,
  now,
  locale,
  className,
  pinned,
}: CoachPanelProps) {
  const [spoilerGuard, setSpoilerGuard] = useState(defaultSpoilerGuard)
  const [allowEngineLines, setAllowEngineLines] = useState(defaultAllowEngineLines)
  const [memoryOpen, setMemoryOpen] = useState(false)

  const fullContext = useMemo<CoachContext>(
    () => ({
      ...context,
      spoilerGuard,
      allowEngineLines,
      ...(allowEngineLines ? {} : { engineLines: [] }),
    }),
    [context, spoilerGuard, allowEngineLines],
  )

  const coach = useCoach({
    port,
    context: fullContext,
    ...(store === undefined ? {} : { store }),
    ...(now === undefined ? {} : { now }),
  })

  // A screen change starts a fresh chat with that screen's intro; the old one stays in history.
  const { newThread } = coach
  const screenRef = useRef(context.screen)
  useEffect(() => {
    if (screenRef.current === context.screen) return
    screenRef.current = context.screen
    newThread()
  }, [context.screen, newThread])

  const paused = defaultModeFor(context.screen) === 'paused'
  const busy = coach.status === 'thinking' || coach.status === 'streaming'
  const layers = useMemo(
    () => describeLayers(fullContext, coach.messages),
    [fullContext, coach.messages],
  )

  // The mode rides along with the screen's line, so the header and each reply's mode tag agree.
  const modeLabel = MODE_INFO[defaultModeFor(context.screen)].label
  const statusLine = busy
    ? 'Writing…'
    : connected
      ? [ctx, modeLabel].filter((part) => part !== undefined && part !== '').join(' · ')
      : 'No model connected'

  const lead = (
    <>
      {intro === undefined ? null : <IntroBubble intro={intro} note={introNote} />}
      {look === undefined ? null : <LookingAt look={look} />}
      {pinned}
    </>
  )

  return (
    <TooltipProvider delayDuration={300}>
      <section
        aria-label="Sage, your chess coach"
        data-slot="coach-panel"
        className={cn('flex min-h-0 flex-1 flex-col bg-card', className)}
      >
        <header className="flex h-16 shrink-0 items-center gap-2 border-b pr-3 pl-4">
          <SageDot large />
          <div className="min-w-0 flex-1 leading-snug">
            <div className="truncate font-semibold" title="Sage, your chess coach">
              Sage
            </div>
            {statusLine === '' ? null : (
              <div className="truncate text-xs text-muted-foreground" data-slot="coach-ctx">
                {connected || busy ? (
                  statusLine
                ) : (
                  <a href={settingsHref} className="underline underline-offset-2">
                    {statusLine}
                  </a>
                )}
              </div>
            )}
          </div>
          <SimpleTooltip content="What Sage sees" side="bottom">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="What Sage sees"
              onClick={() => {
                setMemoryOpen(true)
              }}
            >
              <Eye />
            </Button>
          </SimpleTooltip>
          <ThreadHistory
            threads={coach.threads}
            currentId={coach.threadId}
            onOpen={coach.openThread}
            locale={locale}
          />
          <SimpleTooltip content="New conversation" side="bottom">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="New conversation"
              onClick={newThread}
            >
              <SquarePen />
            </Button>
          </SimpleTooltip>
          {onClose === undefined ? null : (
            <SimpleTooltip content="Close coach" side="bottom">
              <Button variant="ghost" size="icon-sm" aria-label="Close coach" onClick={onClose}>
                <PanelRightClose />
              </Button>
            </SimpleTooltip>
          )}
        </header>

        {paused ? (
          <div
            role="status"
            data-slot="coach-paused"
            className="m-3 mb-0 rounded-xl border bg-muted px-3 py-2.5 text-xs"
          >
            Paused for fair play during a live game
          </div>
        ) : null}

        <CoachThread
          messages={coach.messages}
          status={coach.status}
          threadLabel={coach.threadLabel}
          onQuickReply={coach.send}
          onRetry={coach.canRetry ? coach.retry : undefined}
          renderPreview={renderAttachment}
          loading={loading}
          locale={locale}
          lead={lead}
          empty={
            intro === undefined && look === undefined ? (
              <div className="py-6 text-center text-sm text-muted-foreground">
                <CoachMarkdown text="Ask Sage anything. **Why** a move works beats what the move is." />
              </div>
            ) : null
          }
        />

        {/* Starters only: once the chat has begun they are noise between the reply and the box. */}
        {coach.messages.length === 0 ? (
          <TryAsking tries={tries} onAsk={coach.send} disabled={busy || paused} />
        ) : null}

        <CoachComposer
          onSend={coach.send}
          onCancel={coach.cancel}
          busy={busy}
          disabled={paused}
          spoilerGuard={spoilerGuard}
          onSpoilerGuardChange={setSpoilerGuard}
          allowEngineLines={allowEngineLines}
          onAllowEngineLinesChange={setAllowEngineLines}
        />
        <MemorySheet
          open={memoryOpen}
          onOpenChange={setMemoryOpen}
          layers={layers}
          budget={fullContext.tokenBudget}
          onClear={(layer) => {
            if (layer === 'session') newThread()
            else onClearLayer?.(layer)
          }}
        />
      </section>
    </TooltipProvider>
  )
}
