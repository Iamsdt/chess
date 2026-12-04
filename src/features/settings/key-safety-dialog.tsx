import { KeyRound, Lock, Server, ShieldCheck, TriangleAlert } from 'lucide-react'
import { useId, useState } from 'react'

import { useVaultStatus } from '@/coach/runtime/use-vault-status'
import { MIN_PASSPHRASE_LENGTH, vault } from '@/coach/runtime/vault'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/design'

import type { ReactNode } from 'react'

function Point({
  icon,
  title,
  children,
}: {
  readonly icon: ReactNode
  readonly title: string
  readonly children: ReactNode
}) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-3.5">
        {icon}
      </span>
      <div className="min-w-0 text-[13px] leading-relaxed">
        <div className="font-semibold">{title}</div>
        <div className="text-muted-foreground">{children}</div>
      </div>
    </li>
  )
}

/**
 * "How is my key kept safe?": what the vault does, what no browser can promise, and the two
 * things that actually raise the bar (a passphrase here, or a proxy that keeps the key off the
 * device). The passphrase form drives the vault's own setPassphrase/clearPassphrase/lock.
 */
export function KeySafetyDialog() {
  const ids = useId()
  const status = useVaultStatus()
  const [draft, setDraft] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>, done: string): Promise<void> {
    setBusy(true)
    setMessage('')
    try {
      await action()
      setDraft('')
      setMessage(done)
    } catch (error: unknown) {
      setMessage(error instanceof Error ? error.message : 'That did not work.')
    } finally {
      setBusy(false)
    }
  }

  const passphraseSet = status?.passphraseSet === true
  const locked = status?.locked === true

  return (
    <Dialog
      onOpenChange={() => {
        setDraft('')
        setMessage('')
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-1 font-medium text-foreground underline underline-offset-2 hover:text-primary"
        >
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          How is my key kept safe?
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>How your API key is kept</DialogTitle>
          <DialogDescription>
            There is no server here. The key stays in this browser and goes only to the base URL you
            set.
          </DialogDescription>
        </DialogHeader>

        <ul className="grid gap-3.5">
          <Point icon={<Lock />} title="Encrypted at rest">
            Saved as AES-GCM ciphertext. The key that encrypts it is a non-extractable browser key:
            this page can use it but can never read it out. A copied database from another browser
            or computer cannot be decrypted. Keys are never put in backups.
          </Point>
          <Point icon={<TriangleAlert />} title="What no browser can promise">
            Anyone using this same browser profile, or a malicious extension or script running on
            this page, can use the key while it is unlocked. On a shared computer, add a passphrase
            or don&apos;t save a key at all.
          </Point>
          <Point icon={<KeyRound />} title="Limit what a leaked key can do">
            Create a separate key just for this app, with a low monthly spending limit, and revoke
            it from the provider&apos;s dashboard if you ever doubt it. Ollama or LM Studio on your
            own machine need no key at all.
          </Point>
          <Point icon={<Server />} title="Safest: a proxy you control">
            Keep the key on a small server (for example LiteLLM, or a Cloudflare Worker) that adds
            it to each request. Here, choose <b className="text-foreground">Custom</b> and set the
            proxy&apos;s address as the base URL. The browser then never holds the real key.
          </Point>
        </ul>

        <section className="mt-1 rounded-xl border bg-muted/40 p-3.5" aria-labelledby={`${ids}-h`}>
          <h3 id={`${ids}-h`} className="text-sm font-semibold">
            Passphrase {passphraseSet ? (locked ? '· locked' : '· on') : '· off'}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            A second lock only you know. After each reload, Sage waits until you unlock it in
            Settings. If you forget it, remove the key and paste it again.
          </p>

          {locked ? (
            <p className="mt-2.5 text-xs">Unlock it from the API key field first.</p>
          ) : (
            <form
              className="mt-2.5 flex flex-wrap gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                void run(
                  () => vault.setPassphrase(draft),
                  passphraseSet
                    ? 'Passphrase changed.'
                    : 'Passphrase set. Your key is now locked with it too.',
                )
              }}
            >
              <label htmlFor={`${ids}-pass`} className="sr-only">
                {passphraseSet ? 'New passphrase' : 'Passphrase'}
              </label>
              <input
                id={`${ids}-pass`}
                type="password"
                className="input h-9 min-w-0 flex-1"
                placeholder={`At least ${String(MIN_PASSPHRASE_LENGTH)} characters`}
                autoComplete="new-password"
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value)
                }}
              />
              <Button
                type="submit"
                size="sm"
                className="h-9"
                disabled={busy || draft.length < MIN_PASSPHRASE_LENGTH}
              >
                {passphraseSet ? 'Change' : 'Set passphrase'}
              </Button>
              {passphraseSet ? (
                <div className="flex w-full gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      void run(() => vault.lock(), 'Locked. Unlock it from the API key field.')
                    }}
                  >
                    Lock now
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      void run(() => vault.clearPassphrase(), 'Passphrase removed.')
                    }}
                  >
                    Remove passphrase
                  </Button>
                </div>
              ) : null}
            </form>
          )}
          <p
            className="mt-2 min-h-4 text-xs text-muted-foreground"
            role="status"
            aria-live="polite"
          >
            {message}
          </p>
        </section>
      </DialogContent>
    </Dialog>
  )
}
