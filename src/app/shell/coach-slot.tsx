import { useEffect, useMemo, useRef } from 'react'
import { z } from 'zod'

import {
  buildCoachContext,
  CoachPanel,
  digestThreads,
  useCoachPort,
  useCoachScreenStore,
  type CoachPanelLook,
  type CoachThreadStore,
  type ContextLayerId,
} from '@/coach'
import {
  coachThreadsRepo,
  defineKvKey,
  kvRepo,
  summaryRepo,
  taughtRepo,
  useCoachSummary,
  useKvValue,
  useMistakeThemeCounts,
  useProfile,
  useRecentGames,
  useSettings,
  useTaughtConcepts,
} from '@/data'
import { now } from '@/domain'
import { ThinkNotes } from '@/think'

import { useChatPanel } from './use-chat-panel'

import type { ShellScreen } from '../screens'

/** "What Sage sees" → Profile → Clear: rating, goals, weak themes and games stay home. */
const PROFILE_HIDDEN = defineKvKey('coach-profile-hidden', z.boolean())

/**
 * Chats are written through the repository, and each write refreshes the Summary layer from
 * the chats before it. Why here and not in the hook: the hook knows nothing about Dexie, and
 * the summary is a fact about the stored history, not about one chat.
 */
const THREAD_STORE: CoachThreadStore = {
  list: () => coachThreadsRepo.list(),
  save: async (row) => {
    const saved = await coachThreadsRepo.save(row)
    const older = (await coachThreadsRepo.list()).filter((thread) => thread.id !== row.id)
    const digest = digestThreads(older)
    if (digest === '') await summaryRepo.clear()
    else await summaryRepo.set(digest)
    return saved
  },
}

export interface CoachSlotProps {
  /** `ShellScreen`, not `Screen`: the 404 frame is the smaller shape and still shows Sage. */
  readonly screen: ShellScreen
}

/**
 * The adapter between the shell's panel chrome and the coach's panel body. The shell owns
 * whether the panel is open and where focus goes; the coach owns the thread. This is also
 * where the five memory layers are read from the browser's database and packed into the
 * context the model receives (coach-agent.md §6).
 */
export function CoachSlot({ screen }: CoachSlotProps) {
  const chat = useChatPanel()
  const { coach } = useSettings()
  const { port, live } = useCoachPort()
  const hostRef = useRef<HTMLDivElement>(null)
  const { close, registerComposer } = chat

  const snapshot = useCoachScreenStore((state) => state.snapshot)
  const profile = useProfile()
  const themes = useMistakeThemeCounts()
  const games = useRecentGames(3)
  const taught = useTaughtConcepts(12)
  const summary = useCoachSummary()
  const profileHidden = useKvValue(PROFILE_HIDDEN) === true

  // The panel renders its own composer, so the shell cannot hold a ref to it directly. The
  // panel marks it with `data-slot`, which is the contract for exactly this.
  useEffect(() => {
    const textarea = hostRef.current?.querySelector<HTMLTextAreaElement>(
      '[data-slot="coach-composer"] textarea',
    )
    registerComposer(textarea ?? null)
    return () => {
      registerComposer(null)
    }
  }, [registerComposer, screen.id])

  const context = useMemo(
    () =>
      buildCoachContext({
        screen: screen.id,
        tone: coach.tone,
        now: now(),
        snapshot: snapshot ?? undefined,
        ...(profile === undefined ? {} : { profile }),
        profileHidden,
        weakThemes: [...(themes ?? [])]
          .sort((a, b) => b.count - a.count)
          .map((entry) => entry.theme),
        recentGames: games ?? [],
        taught: taught ?? [],
        summary: summary?.text,
      }),
    [screen.id, coach.tone, snapshot, profile, profileHidden, themes, games, taught, summary],
  )

  const clearLayer = (layer: Exclude<ContextLayerId, 'session'>) => {
    switch (layer) {
      case 'turn':
        useCoachScreenStore.getState().clear()
        return
      case 'profile':
        void kvRepo.set(PROFILE_HIDDEN, true)
        return
      case 'taught':
        void taughtRepo.clear()
        return
      case 'summary':
        void summaryRepo.clear()
        return
    }
  }

  const copy = snapshot?.panel
  const position = snapshot?.position
  const look: CoachPanelLook | undefined =
    position === undefined
      ? undefined
      : {
          fen: position.fen,
          orientation: position.orientation,
          label: snapshot?.look ?? copy?.ctx ?? screen.chat.ctx ?? screen.title,
        }

  return (
    <div ref={hostRef} className="flex min-h-0 flex-1 flex-col">
      <CoachPanel
        port={port}
        // Replies to "no model connected" are not worth keeping; real chats are.
        store={live ? THREAD_STORE : undefined}
        connected={live}
        defaultSpoilerGuard={coach.spoilerGuard}
        defaultAllowEngineLines={coach.allowEngineLines}
        context={context}
        settingsHref="/settings#coach"
        ctx={copy?.ctx ?? screen.chat.ctx}
        intro={copy?.intro ?? screen.chat.intro}
        introNote={copy?.intro === undefined ? screen.chat.introNote : copy.introNote}
        tries={copy?.tries ?? screen.chat.tries}
        look={look}
        onClearLayer={clearLayer}
        pinned={<ThinkNotes />}
        onClose={close}
      />
    </div>
  )
}
