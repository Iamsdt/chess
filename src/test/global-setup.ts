import type { TestProject } from 'vitest/node'

/** Tells tests whether coverage is on. Why: V8 coverage makes code several times
 *  slower, so a timing budget measured under it judges the instrumentation, not
 *  the code. */
export default function setup(project: TestProject): void {
  project.provide('coverageEnabled', project.globalConfig.coverage.enabled)
}

declare module 'vitest' {
  export interface ProvidedContext {
    coverageEnabled: boolean
  }
}
