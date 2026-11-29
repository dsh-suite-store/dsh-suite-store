import { describe, expect, it } from 'vitest'

import {
  SUBMISSION_DRAFT_CACHE_KEY,
  clearSubmissionDraft,
  emptySubmissionDraft,
  loadSubmissionDraft,
  saveSubmissionDraft,
  type DraftStorage,
} from '../src/submission/draft-cache.ts'
import type { SubmissionDraft } from '../src/submission/model.ts'

class MemoryStorage implements DraftStorage {
  readonly values = new Map<string, string>()

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }

  removeItem(key: string): void {
    this.values.delete(key)
  }
}

function draft(overrides: Partial<SubmissionDraft> = {}): SubmissionDraft {
  return {
    owner: 'octocat',
    id: 'daily-driver',
    version: '1.0.0',
    title: { en: 'Daily driver', zh: '日常工具' },
    summary: { en: 'A useful set.', zh: '一组常用插件。' },
    category: 'productivity',
    members: ['owner-one/plugin-one', 'owner-two/plugin-two'],
    ...overrides,
  }
}

describe('submission draft cache', () => {
  it('round-trips every form field and selected member', () => {
    const storage = new MemoryStorage()
    const saved = draft()

    saveSubmissionDraft(storage, saved)

    expect(storage.getItem(SUBMISSION_DRAFT_CACHE_KEY)).not.toBeNull()
    expect(loadSubmissionDraft(storage)).toEqual(saved)
  })

  it('overwrites the previous snapshot as the user edits', () => {
    const storage = new MemoryStorage()
    saveSubmissionDraft(storage, draft())
    const edited = draft({ owner: 'new-owner', members: ['owner-three/plugin-three'] })

    saveSubmissionDraft(storage, edited)

    expect(loadSubmissionDraft(storage)).toEqual(edited)
  })

  it('ignores malformed and unsupported snapshots', () => {
    const storage = new MemoryStorage()
    for (const raw of [
      'not json',
      JSON.stringify({ version: 2, draft: draft() }),
      JSON.stringify({ version: 1, draft: { owner: 'octocat' } }),
      JSON.stringify({ version: 1, draft: draft({ members: [1, 2] as unknown as string[] }) }),
    ]) {
      storage.setItem(SUBMISSION_DRAFT_CACHE_KEY, raw)
      expect(loadSubmissionDraft(storage)).toBeUndefined()
    }
  })

  it('clears the saved snapshot', () => {
    const storage = new MemoryStorage()
    saveSubmissionDraft(storage, draft())

    clearSubmissionDraft(storage)

    expect(storage.getItem(SUBMISSION_DRAFT_CACHE_KEY)).toBeNull()
    expect(loadSubmissionDraft(storage)).toBeUndefined()
  })

  it('never lets storage failures block form editing', () => {
    const storage: DraftStorage = {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('quota') },
      removeItem: () => { throw new Error('denied') },
    }

    expect(loadSubmissionDraft(storage)).toBeUndefined()
    expect(() => saveSubmissionDraft(storage, draft())).not.toThrow()
    expect(() => clearSubmissionDraft(storage)).not.toThrow()
  })

  it('starts with an empty form but keeps the conventional first version', () => {
    expect(emptySubmissionDraft()).toEqual({
      owner: '',
      id: '',
      version: '1.0.0',
      title: { en: '', zh: '' },
      summary: { en: '', zh: '' },
      category: '',
      members: [],
    })
  })
})
