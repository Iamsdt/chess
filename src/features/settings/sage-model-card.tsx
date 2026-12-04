import { useEffect, useId, useRef, useState } from 'react'

import { defaultModelFor, effectiveBaseUrl, PROVIDER_PRESETS } from '@/coach/runtime/providers'
import { useVaultStatus } from '@/coach/runtime/use-vault-status'
import { vault } from '@/coach/runtime/vault'
import { Button } from '@/design'
import type { CoachProvider, CoachSettings } from '@/domain'

import { KeySafetyDialog } from './key-safety-dialog'
import { Card, Field, StatusPill } from './settings-parts'

import type { ReactNode } from 'react'

/**
 * Sage model card: any OpenAI-compatible endpoint, a key kept in this browser, one test button.
 *
 * Why the draft lives in component state and the stored settings only follow on blur: a base
 * URL or model typed half-way is not a setting yet, and the chat runtime reads the stored row
 * at send time. The key never enters settings; it goes to the vault on blur.
 */

/** The six providers the select offers. The enum keeps the rest so older stored rows still parse. */
const PRESETS: readonly {
  readonly id: CoachProvider
  readonly label: string
  readonly modelHint: string
}[] = [
  { id: 'openai', label: 'OpenAI', modelHint: 'model id, e.g. from platform.openai.com' },
  { id: 'anthropic', label: 'Anthropic', modelHint: 'claude-sonnet-5-5' },
  { id: 'gemini', label: 'Gemini', modelHint: 'model id from AI Studio' },
  { id: 'openrouter', label: 'OpenRouter', modelHint: 'vendor/model' },
  { id: 'ollama', label: 'Ollama', modelHint: 'qwen3:8b' },
  { id: 'custom', label: 'Custom', modelHint: 'model id' },
]

interface SageModelCardProps {
  readonly coach: CoachSettings
  readonly onChange: (patch: Partial<CoachSettings>) => void
}

type Outcome =
  | { readonly kind: 'idle' }
  | { readonly kind: 'busy' }
  | { readonly kind: 'ok'; readonly count: number; readonly model: string; readonly has: boolean }
  | { readonly kind: 'http'; readonly status: number }
  | { readonly kind: 'network'; readonly base: string; readonly ollama: boolean }
  | { readonly kind: 'missing-base' }
  | { readonly kind: 'locked' }

function isHttpUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

function ResultLine({ outcome }: { readonly outcome: Outcome }): ReactNode {
  switch (outcome.kind) {
    case 'idle':
      return null
    case 'busy':
      return 'Checking…'
    case 'missing-base':
      return 'Add a base URL first.'
    case 'locked':
      return 'Your key is locked with a passphrase. Unlock it first.'
    case 'http':
      return (
        <>
          <span className="text-destructive">The server answered {outcome.status}.</span> Check the
          key and base URL.
        </>
      )
    case 'network':
      return (
        <>
          <span className="text-destructive">Couldn’t reach {outcome.base}.</span> The URL may be
          wrong, the server down, or the browser blocked it (CORS).
          {outcome.ollama ? ' Check that Ollama was started with the command above.' : null}
        </>
      )
    case 'ok': {
      const found = `${String(outcome.count)} model${outcome.count === 1 ? '' : 's'} available`
      return (
        <>
          <span className="text-success">Connected.</span> {found}
          {outcome.model === '' ? (
            '.'
          ) : outcome.has ? (
            `, including ${outcome.model}.`
          ) : (
            <>
              . <span className="text-destructive">{outcome.model} isn’t one of them.</span>
            </>
          )}
        </>
      )
    }
  }
}

/**
 * Ollama refuses browser requests from origins it was not told about, and the failure looks
 * like a dead server. So the card shows the exact command for this page's origin, ready to copy.
 */
function OllamaOriginNote() {
  const [copied, setCopied] = useState(false)
  const command = `OLLAMA_ORIGINS=${window.location.origin} ollama serve`

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(command)
      setCopied(true)
      window.setTimeout(() => {
        setCopied(false)
      }, 2000)
    } catch {
      // Clipboard can be denied; the command stays visible to copy by hand.
    }
  }

  return (
    <div className="mt-2 rounded-md border border-border/60 bg-muted/30 p-2.5 text-xs text-faint">
      <p>
        Ollama only answers websites it allows. Quit Ollama, then start it with this site’s origin:
      </p>
      <div className="mt-1.5 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate font-mono text-muted-foreground" title={command}>
          {command}
        </code>
        <Button
          variant="ghost"
          className="h-8 shrink-0 px-2 text-xs"
          aria-label="Copy Ollama command"
          onClick={() => {
            void copy()
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <p className="mt-1.5">
        Using the desktop app? Set the variable for the app (macOS:{' '}
        <code className="font-mono">launchctl setenv</code>; Windows: environment variables) and
        restart it. Safari may block local servers; Chrome and Firefox work.
      </p>
    </div>
  )
}

export function SageModelCard({ coach, onChange }: SageModelCardProps) {
  const ids = useId()
  const preset = PROVIDER_PRESETS[coach.provider]
  const noKey = preset.keyPolicy === 'none'
  const known = PRESETS.some((p) => p.id === coach.provider)

  const [baseDraft, setBaseDraft] = useState(effectiveBaseUrl(coach.provider, coach.baseUrl))
  const [modelDraft, setModelDraft] = useState(coach.model)
  const [keyDraft, setKeyDraft] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [locked, setLocked] = useState(false)
  const [passphrase, setPassphrase] = useState('')
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' })
  const stored = useRef('')

  // Locking or unlocking from the safety dialog re-reads the key, so the field follows.
  const vaultLocked = useVaultStatus()?.locked

  // The key follows the provider: each one keeps its own in the vault.
  useEffect(() => {
    let live = true
    const stale = (): boolean => !live
    void (async () => {
      const status = await vault.status()
      if (stale()) return
      setLocked(status.locked)
      if (status.locked) return
      const key = await vault.loadKey(coach.provider)
      if (stale()) return
      stored.current = key ?? ''
      setKeyDraft(key ?? '')
    })()
    return () => {
      live = false
    }
  }, [coach.provider, vaultLocked])

  const hint = PRESETS.find((p) => p.id === coach.provider)?.modelHint ?? 'model id'
  const configured =
    coach.model.trim() !== '' &&
    effectiveBaseUrl(coach.provider, coach.baseUrl) !== '' &&
    (noKey || coach.hasKey)

  function choosePreset(next: CoachProvider): void {
    const nextPreset = PROVIDER_PRESETS[next]
    const model = defaultModelFor(next) ?? coach.model
    setBaseDraft(nextPreset.baseUrl)
    setModelDraft(model)
    setKeyDraft('')
    stored.current = ''
    setOutcome({ kind: 'idle' })
    // A model or address from another provider is a request that always fails.
    onChange({ provider: next, model, baseUrl: undefined })
    void vault.hasKey(next).then((has) => {
      onChange({ hasKey: has })
    })
  }

  function commitBase(): void {
    const value = baseDraft.trim().replace(/\/+$/, '')
    if (value === '' || !isHttpUrl(value)) return
    const next = value === preset.baseUrl ? undefined : value
    if (next !== coach.baseUrl) onChange({ baseUrl: next })
  }

  function commitModel(): void {
    const value = modelDraft.trim()
    if (value !== '' && value !== coach.model) onChange({ model: value })
  }

  async function commitKey(): Promise<void> {
    const value = keyDraft.trim()
    if (value === stored.current || locked) return
    stored.current = value
    if (value === '') {
      await vault.removeKey(coach.provider)
      onChange({ hasKey: false })
    } else {
      await vault.saveKey(coach.provider, value)
      onChange({ hasKey: true })
    }
  }

  async function test(): Promise<void> {
    const base = baseDraft.trim()
    if (base === '') {
      setOutcome({ kind: 'missing-base' })
      return
    }
    if (locked) {
      setOutcome({ kind: 'locked' })
      return
    }
    setOutcome({ kind: 'busy' })
    const model = modelDraft.trim()
    // Only needed here, so the request code stays out of the Settings chunk until it is used.
    const { probeModels } = await import('@/coach/runtime/models')
    const result = await probeModels({
      provider: coach.provider,
      model,
      baseUrl: base,
      apiKey: keyDraft.trim() === '' ? undefined : keyDraft.trim(),
    })
    if (result.kind === 'http') setOutcome({ kind: 'http', status: result.status })
    else if (result.kind === 'network')
      setOutcome({ kind: 'network', base, ollama: coach.provider === 'ollama' })
    else
      setOutcome({
        kind: 'ok',
        count: result.ids.length,
        model,
        has: model !== '' && result.ids.includes(model),
      })
  }

  async function clear(): Promise<void> {
    await vault.removeKey(coach.provider)
    const fallback = PROVIDER_PRESETS.gemini
    setBaseDraft(fallback.baseUrl)
    setModelDraft(defaultModelFor('gemini') ?? '')
    setKeyDraft('')
    stored.current = ''
    setOutcome({ kind: 'idle' })
    onChange({
      provider: 'gemini',
      model: defaultModelFor('gemini') ?? coach.model,
      baseUrl: undefined,
      hasKey: await vault.hasKey('gemini'),
    })
  }

  async function unlock(): Promise<void> {
    try {
      await vault.unlock(passphrase)
    } catch {
      return
    }
    setPassphrase('')
    setLocked(false)
    const key = await vault.loadKey(coach.provider)
    stored.current = key ?? ''
    setKeyDraft(key ?? '')
  }

  return (
    <Card
      title="Sage model"
      aside={<StatusPill ok={configured}>{configured ? 'Configured' : 'Not connected'}</StatusPill>}
      footer={
        <>
          <Button
            variant="outline"
            className="min-h-11"
            onClick={() => {
              void test()
            }}
          >
            Test connection
          </Button>
          <Button
            variant="ghost"
            className="min-h-11"
            onClick={() => {
              void clear()
            }}
          >
            Clear
          </Button>
        </>
      }
    >
      <p className="mb-3.5 text-[13px] text-muted-foreground">
        Sage works with any OpenAI-compatible endpoint: a hosted provider with your API key, or a
        model on your own machine such as Ollama. Nothing is bundled with this site.
      </p>
      <div className="grid gap-4">
        <Field label="Provider" htmlFor={`${ids}-provider`}>
          <select
            id={`${ids}-provider`}
            className="input h-11 w-full"
            value={coach.provider}
            onChange={(e) => {
              choosePreset(e.target.value as CoachProvider)
            }}
          >
            {known ? null : <option value={coach.provider}>{preset.label}</option>}
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Base URL" htmlFor={`${ids}-base`}>
          <input
            id={`${ids}-base`}
            className="input h-11 font-mono"
            value={baseDraft}
            placeholder="https://…/v1"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              setBaseDraft(e.target.value)
            }}
            onBlur={commitBase}
          />
        </Field>
        <Field label="Model" htmlFor={`${ids}-model`}>
          <input
            id={`${ids}-model`}
            className="input h-11 font-mono"
            value={modelDraft}
            placeholder={hint}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              setModelDraft(e.target.value)
            }}
            onBlur={commitModel}
          />
        </Field>
        <Field
          label="API key"
          htmlFor={`${ids}-key`}
          note={noKey ? '(not needed for Ollama)' : undefined}
        >
          <span className="flex gap-2">
            <input
              id={`${ids}-key`}
              className="input h-11 min-w-0 flex-1 font-mono"
              type={showKey ? 'text' : 'password'}
              value={keyDraft}
              placeholder={noKey ? 'leave empty' : 'sk-…'}
              autoComplete="off"
              spellCheck={false}
              disabled={locked}
              onChange={(e) => {
                setKeyDraft(e.target.value)
              }}
              onBlur={() => {
                void commitKey()
              }}
            />
            <Button
              variant="outline"
              className="min-h-11 shrink-0"
              aria-label={showKey ? 'Hide key' : 'Show key'}
              onClick={() => {
                setShowKey((v) => !v)
              }}
            >
              {showKey ? 'Hide' : 'Show'}
            </Button>
          </span>
        </Field>
        {locked ? (
          <Field label="Passphrase" htmlFor={`${ids}-pass`} note="(your key is locked)">
            <span className="flex gap-2">
              <input
                id={`${ids}-pass`}
                className="input h-11 min-w-0 flex-1"
                type="password"
                value={passphrase}
                autoComplete="off"
                onChange={(e) => {
                  setPassphrase(e.target.value)
                }}
              />
              <Button
                variant="outline"
                className="min-h-11 shrink-0"
                disabled={passphrase === ''}
                onClick={() => {
                  void unlock()
                }}
              >
                Unlock
              </Button>
            </span>
          </Field>
        ) : null}
      </div>
      <p className="mt-3 text-xs text-faint">
        Encrypted and stored in this browser only; never in backups, and sent only to the base URL
        above. <KeySafetyDialog />
      </p>
      {preset.id === 'ollama' ? <OllamaOriginNote /> : null}
      <div className="mt-1.5 min-h-5 text-xs text-faint" role="status" aria-live="polite">
        <ResultLine outcome={outcome} />
      </div>
    </Card>
  )
}
