import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'

import { useProfile, useSettings } from '@/data'
import {
  Button,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
  useTheme,
  type BoardTheme,
  type PieceSet,
} from '@/design'
import type {
  BoardSettings,
  CoachSettings,
  CoachTone,
  PlaySettings,
  Settings,
  SkillLevel,
  SoundSettings,
  ThemeMode,
} from '@/domain'

import { AppearancePreview } from './appearance-preview'
import { SageModelCard } from './sage-model-card'
import {
  changeProfile,
  changeSettings,
  downloadBackup,
  importBackupFile,
  wipeEverything,
} from './settings-actions'
import { AccentPicker, Card, Row, Seg, StatusPill } from './settings-parts'

const THEME_OPTIONS: readonly { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const BOARD_OPTIONS: readonly { value: BoardTheme; label: string }[] = [
  { value: 'grove', label: 'Green' },
  { value: 'walnut', label: 'Walnut' },
  { value: 'slate', label: 'Slate' },
  { value: 'dusk', label: 'Dusk' },
  { value: 'sand', label: 'Sand' },
]

const PIECE_OPTIONS: readonly { value: PieceSet; label: string }[] = [
  { value: 'california', label: 'California' },
  { value: 'staunty', label: 'Staunty' },
  { value: 'maestro', label: 'Maestro' },
  { value: 'alpha', label: 'Alpha' },
]

const LEVEL_OPTIONS: readonly { value: SkillLevel; label: string }[] = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'club', label: 'Club' },
  { value: 'strong', label: 'Strong' },
]

const TONE_OPTIONS: readonly { value: CoachTone; label: string }[] = [
  { value: 'friendly', label: 'Friendly' },
  { value: 'blunt', label: 'Blunt' },
  { value: 'socratic', label: 'Socratic' },
]

const ON_OFF: readonly { value: 'on' | 'off'; label: string }[] = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
]

const flag = (on: boolean): 'on' | 'off' => (on ? 'on' : 'off')

/**
 * Settings (`/settings`), after the prototype's `viewSettings`: appearance, the Sage model,
 * Sage behaviour, the engine, the profile and your data. Every control saves as it changes.
 */
type SettingsTab = 'coach' | 'appearance' | 'data'

const TABS: readonly { readonly id: SettingsTab; readonly label: string }[] = [
  { id: 'coach', label: 'Sage' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'data', label: 'Profile & data' },
]

/** The tab named in the URL hash, so "/settings#coach" lands on the model form. */
function tabFromHash(): SettingsTab {
  const hash = typeof window === 'undefined' ? '' : window.location.hash.slice(1)
  return TABS.find((tab) => tab.id === hash)?.id ?? 'coach'
}

/** Inactive panels stay mounted (forms keep their drafts) and are only hidden. */
const PANEL = 'mt-3 data-[state=inactive]:hidden'

export function SettingsScreen() {
  const [tab, setTab] = useState<SettingsTab>(tabFromHash)
  useEffect(() => {
    const onHash = () => {
      setTab(tabFromHash())
    }
    window.addEventListener('hashchange', onHash)
    return () => {
      window.removeEventListener('hashchange', onHash)
    }
  }, [])
  function selectTab(next: string): void {
    const found = TABS.find((entry) => entry.id === next)
    if (found === undefined) return
    setTab(found.id)
    window.history.replaceState(window.history.state, '', `#${found.id}`)
  }

  const {
    theme,
    setTheme,
    board: boardTheme,
    setBoard,
    pieceSet,
    setPieceSet,
    accent,
    setAccent,
  } = useTheme()
  const settings = useSettings()
  const profile = useProfile()
  const importInput = useRef<HTMLInputElement>(null)

  /** What the name field shows while it is being edited; saved on blur. */
  const [nameDraft, setNameDraft] = useState<string | undefined>(undefined)
  const [clearOpen, setClearOpen] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const [wiping, setWiping] = useState(false)

  const { sound, coach, play } = settings
  const skillLevel = profile?.skillLevel ?? 'club'

  /** One funnel: a failed write has to be said out loud. */
  function save(change: (current: Settings) => Settings): void {
    void changeSettings(change).then((result) => {
      if (!result.ok)
        toast.error('That setting was not saved', { description: result.error.message })
    })
  }
  const saveBoard = (patch: Partial<BoardSettings>): void => {
    save((c) => ({ ...c, board: { ...c.board, ...patch } }))
  }
  const saveSound = (patch: Partial<SoundSettings>): void => {
    save((c) => ({ ...c, sound: { ...c.sound, ...patch } }))
  }
  const saveCoach = (patch: Partial<CoachSettings>): void => {
    save((c) => ({ ...c, coach: { ...c.coach, ...patch } }))
  }
  const savePlay = (patch: Partial<PlaySettings>): void => {
    save((c) => ({ ...c, play: { ...c.play, ...patch } }))
  }

  function commitName(): void {
    const trimmed = (nameDraft ?? '').trim()
    setNameDraft(undefined)
    if (nameDraft === undefined || trimmed === '' || trimmed === profile?.displayName) return
    void changeProfile({ displayName: trimmed }).then((result) => {
      if (!result.ok) toast.error('Your name was not saved', { description: result.error.message })
    })
  }

  function onExportBackup(): void {
    void downloadBackup().then((result) => {
      if (!result.ok) {
        toast.error('Backup failed', { description: result.error.message })
        return
      }
      toast.success(`Backup saved · ${result.value.fileName}`, {
        description: 'Everything except your API key.',
      })
    })
  }

  function onImportBackup(file: File | undefined): void {
    if (file === undefined) return
    void importBackupFile(file).then((result) => {
      if (!result.ok) {
        toast.error('That backup could not be imported', { description: result.error.message })
        return
      }
      toast.success('Backup merged', { description: `${String(result.value)} records read.` })
    })
  }

  function onClearAll(): void {
    setWiping(true)
    void wipeEverything().then((result) => {
      if (!result.ok) {
        setWiping(false)
        toast.error('Nothing was cleared', { description: result.error.message })
        return
      }
      // A full load: every live query and cached setting is stale now.
      window.location.assign('/onboarding')
    })
  }

  return (
    <div className="page pb-10 lg:py-5">
      <Tabs value={tab} onValueChange={selectTab} className="gap-0">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h1 className="font-display text-xl leading-tight font-medium tracking-tight">
              Settings
            </h1>
            <p className="text-xs text-muted-foreground">
              Appearance, the coach, the engine and your data.
            </p>
          </div>
          <TabsList aria-label="Settings sections">
            {TABS.map((entry) => (
              <TabsTrigger key={entry.id} value={entry.id} className="px-3">
                {entry.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </header>

        <TabsContent value="coach" forceMount className={PANEL}>
          <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <SageModelCard coach={coach} onChange={saveCoach} />
            <Card title="Sage behaviour">
              <Row title="Blunder guard" hint="Speak up during games before you hang a piece.">
                <Seg
                  label="Blunder guard"
                  value={flag(play.trainingWheels)}
                  options={ON_OFF}
                  onChange={(next) => {
                    savePlay({ trainingWheels: next === 'on' })
                  }}
                />
              </Row>
              <Row title="Spoiler guard" hint="On puzzles, nudge and never tell the answer.">
                <Seg
                  label="Spoiler guard"
                  value={flag(coach.spoilerGuard)}
                  options={ON_OFF}
                  onChange={(next) => {
                    saveCoach({ spoilerGuard: next === 'on' })
                  }}
                />
              </Row>
              <Row title="Tone" hint="How Sage talks to you.">
                <Seg
                  label="Tone"
                  value={coach.tone}
                  options={TONE_OPTIONS}
                  onChange={(next) => {
                    saveCoach({ tone: next })
                  }}
                />
              </Row>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="appearance" forceMount className={PANEL}>
          <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Card title="Appearance">
              <Row title="Theme" hint="Follow the system, or pick one.">
                <Seg
                  label="Theme"
                  value={theme}
                  options={THEME_OPTIONS}
                  onChange={(next) => {
                    setTheme(next)
                    save((c) => ({ ...c, theme: next }))
                  }}
                />
              </Row>
              <Row title="Accent" hint="The app's colour: buttons, highlights, tints.">
                <AccentPicker
                  value={accent}
                  onChange={(next) => {
                    setAccent(next)
                  }}
                />
              </Row>
              <Row title="Board" hint="Square colours.">
                <Seg
                  label="Board"
                  value={boardTheme}
                  options={BOARD_OPTIONS}
                  onChange={(next) => {
                    setBoard(next)
                    saveBoard({ theme: next })
                  }}
                />
              </Row>
              <Row title="Pieces" hint="The piece set on every board.">
                <Seg
                  label="Pieces"
                  value={pieceSet}
                  options={PIECE_OPTIONS}
                  onChange={(next) => {
                    setPieceSet(next)
                    saveBoard({ pieceSet: next })
                  }}
                />
              </Row>
              <Row title="Move sounds" hint="A soft knock on every move, both sides.">
                <Seg
                  label="Move sounds"
                  value={flag(sound.moveSounds)}
                  options={ON_OFF}
                  onChange={(next) => {
                    saveSound({ moveSounds: next === 'on' })
                  }}
                />
              </Row>
              <Row
                title="Alert sounds"
                hint="Check, a piece of yours taken, one minute left, game over."
              >
                <Seg
                  label="Alert sounds"
                  value={flag(sound.alertSounds)}
                  options={ON_OFF}
                  onChange={(next) => {
                    saveSound({ alertSounds: next === 'on' })
                  }}
                />
              </Row>
            </Card>

            <AppearancePreview boardTheme={boardTheme} pieceSet={pieceSet} sound={sound} />
          </div>
        </TabsContent>

        <TabsContent value="data" forceMount className={PANEL}>
          <div className="grid items-start gap-3 lg:grid-cols-2">
            <Card
              title="Profile"
              footer={
                <Button asChild variant="outline" className="min-h-11">
                  <Link to="/onboarding">Run setup again</Link>
                </Button>
              }
            >
              <div className="grid gap-4">
                <div className="grid gap-1.5">
                  <label htmlFor="profile-name" className="text-sm font-medium">
                    Name
                  </label>
                  <input
                    id="profile-name"
                    className="input h-11"
                    value={nameDraft ?? profile?.displayName ?? ''}
                    autoComplete="off"
                    onChange={(e) => {
                      setNameDraft(e.target.value)
                    }}
                    onBlur={commitName}
                  />
                </div>
                <div className="grid gap-1.5">
                  <span className="text-sm font-medium">Level</span>
                  <Seg
                    label="Level"
                    value={skillLevel}
                    options={LEVEL_OPTIONS}
                    onChange={(next) => {
                      void changeProfile({ skillLevel: next }).then((result) => {
                        if (!result.ok)
                          toast.error('Your level was not saved', {
                            description: result.error.message,
                          })
                      })
                    }}
                  />
                </div>
              </div>
            </Card>

            <Card
              title="Your data"
              footer={
                <>
                  <Button variant="outline" className="min-h-11" onClick={onExportBackup}>
                    Export backup
                  </Button>
                  <Button
                    variant="outline"
                    className="min-h-11"
                    onClick={() => {
                      importInput.current?.click()
                    }}
                  >
                    Import backup
                  </Button>
                  <input
                    ref={importInput}
                    type="file"
                    accept="application/json,.json"
                    className="sr-only"
                    aria-label="Backup file"
                    tabIndex={-1}
                    onChange={(e) => {
                      onImportBackup(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  <Button
                    variant="outline"
                    className="min-h-11 text-destructive"
                    onClick={() => {
                      setConfirmation('')
                      setClearOpen(true)
                    }}
                  >
                    Delete local data
                  </Button>
                </>
              }
            >
              <p className="text-[13px] text-muted-foreground">
                Games, solved puzzles and settings live in this browser only.
              </p>
            </Card>

            <Card title="Engine">
              <Row title="Stockfish" hint="Runs in a web worker on this device.">
                <StatusPill ok={false}>Starts when needed</StatusPill>
              </Row>
            </Card>

            <Card title="About">
              <Row
                title="Open source"
                hint="Chess King is free software under the GNU AGPL v3 or later. Stockfish is GPLv3."
              >
                <a
                  href="https://github.com/Iamsdt/chess"
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium underline underline-offset-4"
                >
                  Source code
                </a>
              </Row>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {clearOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cd-h"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="card w-full max-w-[min(440px,calc(100vw-32px))] p-5 shadow-xl sm:p-6">
            <h2 id="cd-h" className="text-xl font-semibold">
              Clear everything on this device?
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Your games, progress, settings and key will be deleted. There’s no server copy, so
              this can’t be undone.
            </p>
            <Button variant="outline" className="mt-4 min-h-11" onClick={onExportBackup}>
              Export a backup first
            </Button>
            <div className="mt-4 grid gap-1.5">
              <label htmlFor="clear-confirm" className="text-sm font-medium">
                Type DELETE to confirm
              </label>
              <input
                id="clear-confirm"
                className="input h-11"
                value={confirmation}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => {
                  setConfirmation(e.target.value)
                }}
              />
            </div>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                className="min-h-11 w-full sm:w-auto"
                onClick={() => {
                  setClearOpen(false)
                }}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                className="min-h-11 w-full sm:w-auto"
                disabled={confirmation !== 'DELETE' || wiping}
                onClick={onClearAll}
              >
                Clear all data
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
