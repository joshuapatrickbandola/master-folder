export {}

declare global {
  interface Window {
    // Matches the object exposed in index.ts. Typed in Phase 1.
    api: unknown
  }
}
