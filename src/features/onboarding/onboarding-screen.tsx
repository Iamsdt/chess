import { useNavigate } from '@tanstack/react-router'
import { Shuffle } from 'lucide-react'
import { useId, useState } from 'react'

import { usePublishCoachContext } from '@/coach/context/screen-context'
import { useProfile } from '@/data'
import { Button, cn, toast } from '@/design'
import type { SkillLevel } from '@/domain'

import { completeOnboarding } from './onboarding-actions'

type Step = 0 | 1 | 2
const LAST_STEP: Step = 2
type CoachChoice = 'key' | 'later'

interface Option<T extends string> {
  readonly id: T
  readonly title: string
  readonly note: string
}

const LEVELS: readonly Option<SkillLevel>[] = [
  { id: 'beginner', title: 'Beginner', note: 'I know the rules' },
  { id: 'club', title: 'Club', note: 'Around 1200–1700' },
  { id: 'strong', title: 'Strong', note: '1800 and up' },
]

const NAME_WORDS = ['Quiet', 'Bold', 'Swift', 'Clever', 'Steady', 'Sharp', 'Brave', 'Calm']
const NAME_PIECES = ['Knight', 'Bishop', 'Rook', 'Pawn', 'Queen', 'King']
const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)] as T

/** A friendly placeholder name, so nobody has to type one to get going. */
function randomPlayerName(): string {
  return `${pick(NAME_WORDS)} ${pick(NAME_PIECES)} ${String(10 + Math.floor(Math.random() * 90))}`
}

const COACH: readonly Option<CoachChoice>[] = [
  { id: 'key', title: 'Set it up now', note: 'API key, model and base URL in Settings' },
  { id: 'later', title: 'Later', note: 'Engine, puzzles and games work without it' },
]

/** What the user has changed so far; anything absent falls back to what is already saved. */
interface Draft {
  name?: string
  level?: SkillLevel
  coach?: CoachChoice
}

function Choice({
  option,
  pressed,
  onSelect,
}: {
  readonly option: Option<string>
  readonly pressed: boolean
  readonly onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onSelect}
      className={cn(
        'flex min-h-11 cursor-pointer flex-col gap-1 rounded-lg border bg-frame p-3.5 text-left transition hover:border-ring/60',
        pressed && 'border-primary bg-accent/60',
      )}
    >
      <b className="font-semibold">{option.title}</b>
      <span className="text-[12.5px] text-muted-foreground">{option.note}</span>
    </button>
  )
}

/**
 * Onboarding (`/onboarding`) — `viewOnboarding` in the prototype: three quick steps (a name,
 * pre-filled with a random one; how strong you are; Sage now or later). Nothing is written until the last
 * step, so closing the tab half-way leaves nothing half-made; replaying setup from
 * Settings starts from the saved answers and never resets earned ratings.
 */
export function OnboardingScreen() {
  const navigate = useNavigate()
  const profile = useProfile()
  const [step, setStep] = useState<Step>(0)
  const [draft, setDraft] = useState<Draft>({})
  const [finishing, setFinishing] = useState(false)
  const nameId = useId()
  const [fallbackName] = useState(randomPlayerName)

  // "Player" is the old stand-in for "no name given": offer a real one instead.
  const saved = profile?.displayName
  const name = draft.name ?? (saved === undefined || saved === 'Player' ? fallbackName : saved)
  const level = draft.level ?? profile?.skillLevel ?? 'beginner'
  // No longer asked: a replayed setup keeps whatever goals were saved before.
  const goals = profile?.goals ?? []
  const coach = draft.coach ?? 'later'

  usePublishCoachContext({
    look: 'First-run setup',
    panel: {
      ctx: 'First-run setup',
      intro: 'Three quick steps so I can pitch puzzles and games at the right level.',
    },
  })

  function finish(): void {
    if (finishing) return
    setFinishing(true)
    void completeOnboarding({ displayName: name, skillLevel: level, goals }).then((result) => {
      if (!result.ok) {
        setFinishing(false)
        toast.error('Setup was not saved', { description: result.error.message })
        return
      }
      void navigate({ to: coach === 'key' ? '/settings' : '/' })
    })
  }

  function next(): void {
    if (step === LAST_STEP) finish()
    else setStep((current) => (current + 1) as Step)
  }

  return (
    <main className="mx-auto mt-[4vh] w-full max-w-[640px] px-4 pb-10">
      <h1 className="sr-only">Welcome</h1>
      <div className="card">
        <div className="p-5 sm:p-[26px]">
          <div
            className="mb-[18px] flex gap-1.5"
            role="img"
            aria-label={`Step ${String(step + 1)} of ${String(LAST_STEP + 1)}`}
          >
            {[0, 1, 2].map((index) => (
              <i
                key={index}
                className={cn('h-[3px] flex-1 rounded-sm bg-border', index <= step && 'bg-primary')}
              />
            ))}
          </div>

          {step === 0 && (
            <>
              <h2 className="font-display text-xl font-semibold">What should I call you?</h2>
              <p className="mt-1 mb-4 text-sm text-muted-foreground">
                We picked one for you. Keep it, shuffle, or type your own. Shown only on this
                device.
              </p>
              <label htmlFor={nameId} className="sr-only">
                Your name
              </label>
              <div className="flex gap-2">
                <input
                  id={nameId}
                  className="input h-11 flex-1 text-base"
                  value={name}
                  maxLength={40}
                  autoComplete="off"
                  onChange={(event) => {
                    setDraft((d) => ({ ...d, name: event.target.value }))
                  }}
                />
                <Button
                  variant="outline"
                  size="icon"
                  className="size-11"
                  aria-label="Another random name"
                  onClick={() => {
                    setDraft((d) => ({ ...d, name: randomPlayerName() }))
                  }}
                >
                  <Shuffle aria-hidden="true" />
                </Button>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <h2 className="font-display text-xl font-semibold">How strong are you?</h2>
              <p className="mt-1 mb-4 text-sm text-muted-foreground">
                A rough guess is fine. Puzzles adjust as you go.
              </p>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
                {LEVELS.map((option) => (
                  <Choice
                    key={option.id}
                    option={option}
                    pressed={level === option.id}
                    onSelect={() => {
                      setDraft((d) => ({ ...d, level: option.id }))
                    }}
                  />
                ))}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2 className="font-display text-xl font-semibold">Connect Sage to a model?</h2>
              <p className="mt-1 mb-4 text-sm text-muted-foreground">
                Sage needs a model to talk. Use a hosted provider with your API key, or your own
                Ollama. You can connect now or later in Settings; everything else works without one.
              </p>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
                {COACH.map((option) => (
                  <Choice
                    key={option.id}
                    option={option}
                    pressed={coach === option.id}
                    onSelect={() => {
                      setDraft((d) => ({ ...d, coach: option.id }))
                    }}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t px-[18px] py-3.5">
          <Button
            variant="ghost"
            disabled={step === 0 || finishing}
            onClick={() => {
              setStep((current) => Math.max(current - 1, 0) as Step)
            }}
          >
            Back
          </Button>
          <span className="flex gap-2">
            <Button variant="ghost" disabled={finishing} onClick={finish}>
              Skip
            </Button>
            <Button disabled={finishing} onClick={next}>
              {step === LAST_STEP ? 'Finish' : 'Continue'}
            </Button>
          </span>
        </div>
      </div>
    </main>
  )
}
