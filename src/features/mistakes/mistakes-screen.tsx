import { Inbox, Play } from 'lucide-react'
import { useMemo, useState } from 'react'

import { usePublishCoachContext } from '@/coach/context/screen-context'
import { useMistakes, useSrsCards } from '@/data'
import { Button, EmptyState, toast } from '@/design'
import type { MistakeEntry } from '@/domain'
import type { Engine } from '@/engine'
import {
  DAILY_NEW_CAP,
  DAILY_REVIEW_CAP,
  loadReviewQueue,
  postponeDue,
  type ReviewItem,
} from '@/features/srs'
import { ReviewSession } from '@/features/srs/review-session'
import { moveLabel } from '@/think'

import { arrangeRows, buildBank, estimateMinutes, type BankRow } from './bank'
import { costInPawns } from './cost'
import { MistakeFix } from './mistake-fix'

/** Cards shown before "Show more". */
const PAGE_SIZE = 12

export interface MistakesScreenProps {
  /** Injected by tests so "Why is it bad?" and Think run against a fake engine. */
  readonly engine?: Engine | undefined
}

/**
 * `/mistakes` (prototype `viewMistakes`): positions from your own games where a better move
 * existed. Open one to find it; "Start review" runs what is due through the spaced-repetition
 * session. Both open in place, so no route is needed.
 */
export function MistakesScreen({ engine }: MistakesScreenProps = {}) {
  const mistakes = useMistakes()
  const cards = useSrsCards('mistake')

  const [session, setSession] = useState<readonly ReviewItem[] | null>(null)
  const [fixing, setFixing] = useState<MistakeEntry | null>(null)
  const [starting, setStarting] = useState(false)
  const [visible, setVisible] = useState(PAGE_SIZE)

  const bank = useMemo(
    () =>
      mistakes === undefined || cards === undefined ? null : buildBank(mistakes, cards, new Date()),
    [mistakes, cards],
  )
  const rows = useMemo(() => (bank === null ? [] : arrangeRows(bank.rows, 'all', 'due')), [bank])

  usePublishCoachContext(
    fixing !== null || session !== null
      ? null
      : {
          look: 'Mistake bank',
          panel: {
            ctx: 'Mistake bank',
            intro:
              'Each of these is a moment from your games where a better move existed. Fix one and it leaves the bank.',
            tries: ['Which mistakes repeat?'],
          },
        },
  )

  if (session !== null) {
    return (
      <ReviewSession
        items={session}
        onExit={() => {
          setSession(null)
        }}
      />
    )
  }

  if (fixing !== null) {
    return (
      <MistakeFix
        mistake={fixing}
        engine={engine}
        onExit={() => {
          setFixing(null)
        }}
      />
    )
  }

  const startReview = async () => {
    setStarting(true)
    try {
      const items = await loadReviewQueue(new Date())
      if (items.length === 0) {
        toast('Nothing is due right now. Small and steady wins.')
        return
      }
      setSession(items)
    } finally {
      setStarting(false)
    }
  }

  const postpone = async () => {
    const moved = await postponeDue(new Date())
    toast(
      moved.ok ? 'Moved to tomorrow. Your streak is safe.' : 'That could not be saved just now.',
    )
  }

  const dueCount = bank?.dueCount ?? 0
  const sessionSize = Math.min(dueCount, DAILY_NEW_CAP + DAILY_REVIEW_CAP)

  return (
    <div className="page lg:py-5">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="font-display text-xl leading-tight font-medium tracking-tight">
            Mistakes
          </h1>
          <p className="text-xs text-muted-foreground">
            Positions from your games where you went wrong. Find the better move, and it leaves the
            bank.
          </p>
        </div>
        {bank === null || bank.total === 0 ? null : (
          <section className="flex flex-wrap items-center gap-x-3 gap-y-2" aria-label="Due today">
            <p className="text-sm text-muted-foreground">
              <span className="font-mono font-semibold text-foreground">{dueCount}</span> due today
              <span aria-hidden="true"> · </span>
              {bank.total} in the bank
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              disabled={dueCount === 0}
              onClick={() => {
                void postpone()
              }}
            >
              Not today
            </Button>
            <Button
              size="sm"
              disabled={dueCount === 0 || starting}
              onClick={() => {
                void startReview()
              }}
            >
              <Play aria-hidden="true" />
              Start review
              {dueCount === 0 ? '' : ` · ~${String(estimateMinutes(sessionSize))} min`}
            </Button>
          </section>
        )}
      </header>

      {bank === null ? (
        <p className="mt-4 text-sm text-muted-foreground" role="status">
          Opening your bank…
        </p>
      ) : bank.total === 0 ? (
        <EmptyState
          className="mt-4"
          icon={Inbox}
          title="Nothing in the bank yet"
          description="Review a game or miss a puzzle and the position lands here, ready for you to fix."
        />
      ) : (
        <>
          <section className="mt-4" aria-label="Your mistakes">
            <ul className="grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-[repeat(auto-fill,minmax(230px,1fr))]">
              {rows.slice(0, visible).map((row, i) => (
                <li key={row.id} className="min-w-0">
                  <MistakeCard
                    row={row}
                    code={`MB-${String(i + 1).padStart(2, '0')}`}
                    onOpen={() => {
                      setFixing(row.mistake)
                    }}
                  />
                </li>
              ))}
            </ul>

            {rows.length > visible ? (
              <div className="mt-4 flex justify-center">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setVisible((count) => count + PAGE_SIZE)
                  }}
                >
                  Show more ({rows.length - visible} left)
                </Button>
              </div>
            ) : null}
          </section>
        </>
      )}
    </div>
  )
}

function MistakeCard({
  row,
  code,
  onOpen,
}: {
  readonly row: BankRow
  readonly code: string
  readonly onOpen: () => void
}) {
  const { mistake } = row
  const cost = costInPawns(mistake)
  const mastered = row.dueText === 'Mastered'
  const side = mistake.yourColor === 'white' ? 'White' : 'Black'
  return (
    <article className="card h-full">
      <button
        type="button"
        onClick={onOpen}
        className="flex h-full w-full cursor-pointer flex-col gap-1 rounded-lg p-3.5 text-left transition-colors outline-none hover:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-medium text-muted-foreground">{code}</span>
          <span
            className={`inline-flex h-5 items-center gap-1.5 rounded-full border px-2 text-[11px] whitespace-nowrap ${
              mastered ? 'text-q-best' : row.isDue ? 'text-q-mistake' : 'text-muted-foreground'
            }`}
          >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current opacity-80" />
            {row.isDue ? 'Due' : row.dueText}
          </span>
        </span>
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-mono text-sm font-semibold">
            {row.skipped
              ? 'You skipped this one'
              : `You played ${moveLabel(mistake.fen, mistake.playedSan)}`}
          </span>
          {cost === null ? null : (
            <span className="shrink-0 font-mono text-xs text-q-mistake" title="Cost in pawns">
              <span className="sr-only">Cost </span>−{cost.toFixed(2)}
            </span>
          )}
        </span>
        <span className="truncate text-xs text-muted-foreground">{row.origin}</span>
        {/* Always drawn, empty when there is no cost, so every card is the same height. */}
        <span className="mt-1 block h-1 overflow-hidden rounded bg-muted" aria-hidden="true">
          {cost === null ? null : (
            <i
              className="block h-full rounded bg-q-mistake"
              style={{ width: `${String(Math.min(100, cost * 30))}%` }}
            />
          )}
        </span>
        <span className="mt-auto flex justify-between pt-1.5 text-xs text-muted-foreground">
          <span>{side} to move</span>
          <span className="font-medium text-foreground">{mastered ? 'Again' : 'Fix it'} →</span>
        </span>
      </button>
    </article>
  )
}
