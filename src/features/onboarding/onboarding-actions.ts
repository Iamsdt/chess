import { profileRepo } from '@/data'
import { createProfile, now, ok, type Result, type SkillLevel } from '@/domain'

export interface OnboardingAnswers {
  readonly displayName: string
  readonly skillLevel: SkillLevel
  readonly goals: readonly string[]
}

/**
 * Writes what the four questions asked, in one go, at the end.
 *
 * Why at the end and not per step: a person who closes the tab at step 2 has not finished
 * setup, so nothing half-made should exist. Why it also works on a replay: the profile row
 * is updated, not replaced, so re-running first-run setup from Settings never resets the
 * ratings the user has earned.
 */
export async function completeOnboarding(answers: OnboardingAnswers): Promise<Result<void>> {
  const name = answers.displayName.trim() === '' ? 'Player' : answers.displayName.trim()
  const existing = await profileRepo.get()

  const saved =
    existing === undefined
      ? await profileRepo.save(
          createProfile({
            displayName: name,
            skillLevel: answers.skillLevel,
            goals: answers.goals,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            onboardingCompleted: true,
          }),
        )
      : await profileRepo.update({
          displayName: name,
          skillLevel: answers.skillLevel,
          goals: [...answers.goals],
          onboardingCompletedAt: existing.onboardingCompletedAt ?? now(),
        })
  return saved.ok ? ok(undefined) : saved
}
