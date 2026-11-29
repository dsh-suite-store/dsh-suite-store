/**
 * Persist an unfinished suite submission across modal closes and page reloads.
 *
 * The cache is deliberately a small, versioned browser-storage record. Storage
 * can be unavailable (privacy mode, embedded hosts), so every operation is
 * best-effort: losing persistence must never block the form itself.
 */

import type { SubmissionDraft } from './model.ts'

export const SUBMISSION_DRAFT_CACHE_KEY = 'dsh-suite-store.submission-draft.v1'

const CACHE_VERSION = 1

/** The storage methods this module needs, kept narrow so tests can use a Map. */
export interface DraftStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** A fresh form, including the conventional first version value. */
export function emptySubmissionDraft(): SubmissionDraft {
  return {
    owner: '',
    id: '',
    version: '1.0.0',
    title: { en: '', zh: '' },
    summary: { en: '', zh: '' },
    category: '',
    members: [],
  }
}

/** The host's localStorage, or undefined when the host has disabled it. */
export function submissionDraftStorage(): DraftStorage | undefined {
  try {
    return typeof globalThis.localStorage === 'undefined' ? undefined : globalThis.localStorage
  } catch {
    return undefined
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function localized(value: unknown): value is { en: string; zh: string } {
  return isRecord(value) && typeof value['en'] === 'string' && typeof value['zh'] === 'string'
}

function submissionDraft(value: unknown): SubmissionDraft | undefined {
  if (!isRecord(value)) return undefined
  if (
    typeof value['owner'] !== 'string'
    || typeof value['id'] !== 'string'
    || typeof value['version'] !== 'string'
    || typeof value['category'] !== 'string'
    || !localized(value['title'])
    || !localized(value['summary'])
    || !Array.isArray(value['members'])
    || !value['members'].every((member) => typeof member === 'string')
  ) return undefined

  return {
    owner: value['owner'],
    id: value['id'],
    version: value['version'],
    title: { ...value['title'] },
    summary: { ...value['summary'] },
    category: value['category'],
    members: [...value['members']],
  }
}

/** Read a saved draft. Missing, malformed or future-version data is ignored. */
export function loadSubmissionDraft(storage: DraftStorage | undefined): SubmissionDraft | undefined {
  if (storage === undefined) return undefined
  try {
    const raw = storage.getItem(SUBMISSION_DRAFT_CACHE_KEY)
    if (raw === null) return undefined
    const payload: unknown = JSON.parse(raw)
    if (!isRecord(payload) || payload['version'] !== CACHE_VERSION) return undefined
    return submissionDraft(payload['draft'])
  } catch {
    return undefined
  }
}

/** Replace the previous snapshot with the current form state. */
export function saveSubmissionDraft(storage: DraftStorage | undefined, draft: SubmissionDraft): void {
  if (storage === undefined) return
  try {
    storage.setItem(SUBMISSION_DRAFT_CACHE_KEY, JSON.stringify({ version: CACHE_VERSION, draft }))
  } catch {
    // A full or unavailable store must not take the submission form down.
  }
}

/** Invalidate the snapshot after reset or a successfully generated file. */
export function clearSubmissionDraft(storage: DraftStorage | undefined): void {
  if (storage === undefined) return
  try {
    storage.removeItem(SUBMISSION_DRAFT_CACHE_KEY)
  } catch {
    // Clearing is best-effort for the same reason writing is.
  }
}
