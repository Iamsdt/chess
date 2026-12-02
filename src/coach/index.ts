/**
 * S09 (chat UI) + S21 (providers, crypto) · the Sage coach.
 *
 * The seam is `CoachPort`. Everything exported here is written against it, and
 * nothing here knows — or may learn — which provider answers. S21 implements the
 * port and hands it to `<CoachPanel port={…}>`; not one component changes.
 */

/* The provider seam S21 implements. */
export {
  CoachDeltaSchema,
  CoachError,
  coachErrorMessage,
  GENERIC_COACH_ERROR,
  isCoachError,
  type CoachDelta,
  type CoachPort,
  type CoachSendOptions,
} from './port'

/* A scripted port for tests. The app never answers from it. */
export {
  createMockCoach,
  DEFAULT_MOCK_SCRIPT,
  type MockCoachOptions,
  type MockCoachReply,
} from './mock-coach'

export { defaultModeFor, MODE_INFO } from './modes'

/* Thread state: streaming, cancellation, retry, history. */
export {
  applyCoachDelta,
  useCoach,
  threadRow,
  type CoachStatus,
  type CoachThreadStore,
  type CoachThreadSummary,
  type UseCoachOptions,
  type UseCoachResult,
} from './use-coach'

/* S21b · context and memory: what Sage sees, built from the browser's database. */
export {
  buildCoachContext,
  CONTEXT_TOKEN_BUDGET,
  type BuildContextInput,
  type CoachPanelCopy,
  type CoachScreenSnapshot,
  type TaughtRecord,
} from './context/build-context'
export { usePublishCoachContext, useCoachScreenStore } from './context/screen-context'
export { describeLayers, type ContextLayer, type ContextLayerId } from './context/layers'
export { digestThreads } from './context/summary'

/* S21 · the real runtime: providers, key vault, AI SDK port, usage meter. */
export { createAiSdkCoach, toModelMessages, type CoachRuntimeConfig } from './runtime/ai-sdk-port'
export { createLanguageModel, type CoachModelConfig } from './runtime/create-model'
export { toCoachError, type ErrorContext } from './runtime/errors'
export { listModels, testConnection, type ConnectionResult, type ModelInfo } from './runtime/models'
export {
  defaultModelFor,
  effectiveBaseUrl,
  isConfigured,
  normalizeBaseUrl,
  PROVIDER_LIST,
  PROVIDER_PRESETS,
  providerLabel,
  providerPreset,
  type ProviderPreset,
  type ProviderSdkKind,
  type SuggestedModel,
} from './runtime/providers'
export { buildSystemPrompt, estimateTokens, modeForContext } from './runtime/system-prompt'
export { createCoachTools } from './runtime/tools'
export {
  assertUnderCap,
  monthKey,
  readMonthUsage,
  recordUsage,
  useCoachUsage,
  type CoachMonthUsage,
  type CoachUsageMeter,
} from './runtime/usage'
export { useCoachPort, type CoachPortHandle } from './runtime/use-coach-port'
export { createUnconfiguredCoach, NOT_CONFIGURED_REPLY } from './runtime/unconfigured-port'
export { useVaultStatus } from './runtime/use-vault-status'
export {
  createVault,
  isVaultLockedError,
  MIN_PASSPHRASE_LENGTH,
  vault,
  VaultCorruptError,
  VaultLockedError,
  VaultPassphraseError,
  type Vault,
  type VaultStatus,
} from './runtime/vault'

/* The panel S04 mounts, and the pieces a feature may want on its own. */
export {
  CoachPanel,
  type CoachContextBase,
  type CoachPanelLook,
  type CoachPanelProps,
} from './components/coach-panel'
export { CoachComposer, type CoachComposerProps } from './components/coach-composer'
export {
  CoachThread,
  VIRTUALIZE_AFTER_ROWS,
  type CoachThreadProps,
} from './components/coach-thread'
export { MessageBubble, type MessageBubbleProps } from './components/message-bubble'
export { AttachmentCard, type AttachmentCardProps } from './components/attachment-card'
export { PositionPreview, type PositionPreviewProps } from './components/position-preview'
export { CoachMarkdown, type CoachMarkdownProps } from './components/coach-markdown'
export { MemorySheet } from './components/memory-sheet'
export { AttachmentView } from './components/attachment-view'
export { TypingIndicator } from './components/typing-indicator'

/* Pure helpers, useful to S21's context builder and to tests. */
export {
  coachMarkdownToPlainText,
  parseCoachMarkdown,
  type CoachBlock,
  type CoachSpan,
} from './markdown'
export {
  formatMessageTime,
  groupMessagesByDay,
  type CoachDayGroup,
  type GroupMessagesOptions,
} from './time'
export { newMessageId, newThreadId } from './ids'
export { formatCost, formatTokens } from './format'
