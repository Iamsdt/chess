import { useSettings } from '@/data'
import {
  Button,
  Progress,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/design'

import { formatTokens } from '../format'
import { useCoachUsage } from '../runtime/usage'

import type { ContextLayer, ContextLayerId } from '../context/layers'

export interface MemorySheetProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** The five layers of the next request, from `describeLayers`: exactly what would be sent. */
  readonly layers: readonly ContextLayer[]
  readonly budget: number
  readonly onClear: (layer: ContextLayerId) => void
}

/**
 * "What Sage sees" (coach-agent.md §6): the five memory layers as they would be sent with the
 * next question, the context budget and this month's token use. Everything shown is read from
 * the browser's database or the screen; a layer with nothing in it says so.
 */
export function MemorySheet({ open, onOpenChange, layers, budget, onClear }: MemorySheetProps) {
  const { coach } = useSettings()
  const { total: monthTokens } = useCoachUsage()
  const used = layers.reduce((sum, layer) => sum + layer.tokens, 0)
  const cap = coach.monthlyTokenCap

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto sm:max-w-md"
        data-slot="coach-memory-sheet"
      >
        <SheetHeader>
          <SheetTitle>What Sage sees</SheetTitle>
          <SheetDescription>
            This is what goes with your next question. It is kept in this browser; clear a layer and
            Sage forgets it.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-3 px-4 pb-6">
          <div>
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
              <span>Context budget</span>
              <span>
                {formatTokens(used)} of {formatTokens(budget)} tokens
              </span>
            </div>
            <Progress
              value={Math.min(100, (used / Math.max(1, budget)) * 100)}
              aria-label="Context tokens used"
            />
          </div>

          <ul className="space-y-2">
            {layers.map((layer) => (
              <li key={layer.id} className="rounded-xl border p-3 text-sm" data-layer={layer.id}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{layer.label}</span>
                  <span className="text-xs text-muted-foreground">{layer.tokens} tokens</span>
                </div>
                <p className="text-xs text-muted-foreground">{layer.holds}</p>
                {layer.lines.length === 0 ? (
                  <p className="mt-1.5 text-xs text-faint">Nothing here yet.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1 text-xs break-words">
                    {layer.lines.slice(0, 8).map((line, index) => (
                      // Lines can repeat (two identical questions); position is the identity.
                      <li key={index}>{line}</li>
                    ))}
                    {layer.lines.length > 8 ? (
                      <li className="text-muted-foreground">and {layer.lines.length - 8} more</li>
                    ) : null}
                  </ul>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="mt-1"
                  disabled={layer.lines.length === 0}
                  aria-label={`Clear ${layer.label}`}
                  onClick={() => {
                    onClear(layer.id)
                  }}
                >
                  Clear
                </Button>
              </li>
            ))}
          </ul>

          <div data-slot="coach-monthly-meter">
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
              <span>This month</span>
              <span>
                {formatTokens(monthTokens)}
                {cap > 0 ? ` of ${formatTokens(cap)} tokens` : ' tokens'}
              </span>
            </div>
            {cap > 0 ? (
              <Progress
                value={Math.min(100, (monthTokens / cap) * 100)}
                aria-label="Tokens used this month"
              />
            ) : null}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
