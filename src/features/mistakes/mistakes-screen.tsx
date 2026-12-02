import { Inbox, Play } from 'lucide-react'
import { useMemo, useState } from 'react'

import { usePublishCoachContext } from '@/coach/context/screen-context'
import { useMistakes, useSrsCards } from '@/data'
import { Button, CtaButton, EmptyState, toast } from '@/design'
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
const PAGE_SIZE = 9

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
    <div className="page">
      <header>
        <h1 className="page-title">Mistakes</h1>
        <p className="mt-1 max-w-[60ch] text-sm text-muted-foreground">
          Positions from your games where you went wrong. Find the better move, and it leaves the
          bank.
        </p>
      </header>

      {bank === null ? (
        <p className="mt-6 text-sm text-muted-foreground" role="status">
          Opening your bank…
        </p>
      ) : bank.total === 0 ? (
        <EmptyState
          className="mt-6"
          icon={Inbox}
          title="Nothing in the bank yet"
          description="Review a game or miss a puzzle and the position lands here, ready for you to fix."
        />
      ) : (
        <>
          <section
            className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2.5"
            aria-label="Due today"
          >
            <p className="text-sm text-muted-foreground">
              <span className="font-mono font-semibold text-foreground">{dueCount}</span> due today
              <span aria-hidden="true"> · </span>
              {bank.total} in the bank
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <CtaButton
                className="h-11"
                disabled={dueCount === 0 || starting}
                onClick={() => {
                  void startReview()
                }}
              >
                <Play className="size-[18px]" aria-hidden="true" />
                Start review
                {dueCount === 0 ? '' : ` · ~${String(estimateMinutes(sessionSize))} min`}
              </CtaButton>
              <Button
                variant="ghost"
                className="h-11 text-muted-foreground"
                disabled={dueCount === 0}
                onClick={() => {
                  void postpone()
                }}
              >
                Not today
              </Button>
            </div>
          </section>

          <section className="mt-5" aria-label="Your mistakes">
            <ul className="grid list-none grid-cols-1 gap-3.5 p-0 sm:grid-cols-[repeat(auto-fill,minmax(290px,1fr))]">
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
              <div className="mt-5 flex justify-center">
                <Button
                  variant="outline"
                  className="min-h-11"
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
        className="flex h-full w-full cursor-pointer flex-col gap-1.5 rounded-lg p-[18px] text-left transition-colors outline-none hover:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-medium text-muted-foreground">{code}</span>
          <span
            className={`inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs whitespace-nowrap ${
              mastered ? 'text-q-best' : row.isDue ? 'text-q-mistake' : 'text-muted-foreground'
            }`}
          >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current opacity-80" />
            {row.isDue ? 'Due' : row.dueText}
          </span>
        </span>
        <span className="mt-2 font-mono text-[15px] font-semibold">
          {row.skipped
            ? 'You skipped this one'
            : `You played ${moveLabel(mistake.fen, mistake.playedSan)}`}
        </span>
        <span className="text-[13px] text-muted-foreground">{row.origin}</span>
        {cost === null ? null : (
          <>
            <span className="mt-2.5 flex justify-between text-[12.5px] text-muted-foreground">
              <span>Cost</span>
              <span className="font-mono">−{cost.toFixed(2)}</span>
            </span>
            <span className="block h-1 overflow-hidden rounded bg-muted" aria-hidden="true">
              <i
                className="block h-full rounded bg-q-mistake"
                style={{ width: `${String(Math.min(100, cost * 30))}%` }}
              />
            </span>
          </>
        )}
        <span className="mt-auto flex justify-between border-t pt-3 text-[12.5px] text-muted-foreground">
          <span>{side} to move</span>
          <span>{mastered ? 'Again' : 'Fix it'} →</span>
        </span>
      </button>
    </article>
  )
}
