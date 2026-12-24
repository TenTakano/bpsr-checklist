import { describe, expect, it, vi } from 'vitest'
import { DAILY_TASKS, WEEKLY_TASKS } from '../data/projectTasksResolver'
import { storeWithCharacter } from '../test/fixtures'
import {
  BACKUP_STORAGE_KEY,
  IMPORT_BACKUP_STORAGE_KEY,
  RESET_BACKUP_STORAGE_KEY,
  STORAGE_KEY,
  backupCorruptedStore,
  backupPreImportStore,
  backupResetSnapshot,
  createInitialStore,
  diffRemovedProgress,
  diffResetProgress,
  loadStore,
  saveStore,
} from './persistence'
import { applyResets } from './reducer'

const sampleStore = () =>
  storeWithCharacter({ progress: { 'char-1': { daily_a: 2 } } })

describe('createInitialStore', () => {
  it('returns a store with one default NoName character', () => {
    const initial = createInitialStore()
    expect(initial.characters).toHaveLength(1)
    expect(initial.characters[0].name).toBe('NoName')
  })
})

describe('loadStore', () => {
  it('returns a store with one default NoName character when nothing is stored', () => {
    const result = loadStore()
    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.characters).toHaveLength(1)
      expect(result.store.characters[0].name).toBe('NoName')
      expect(result.store.progress).toEqual({})
    }
  })

  it('round-trips a valid store through save and load', () => {
    const store = sampleStore()
    const saveResult = saveStore(store)
    expect(saveResult.status).toBe('ok')

    const loadResult = loadStore()
    expect(loadResult.status).toBe('ok')
    if (loadResult.status === 'ok') {
      expect(loadResult.store).toEqual(store)
    }
  })

  it('recovers with the corrupted raw value when the stored value is not valid JSON', () => {
    localStorage.setItem(STORAGE_KEY, '{not valid json')

    const result = loadStore()

    expect(result.status).toBe('recovered')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{not valid json')
    if (result.status === 'recovered') {
      expect(result.corruptedRaw).toBe('{not valid json')
      expect(result.store.characters).toHaveLength(1)
      expect(result.store.characters[0].name).toBe('NoName')
    }
  })

  it('recovers with the corrupted raw value when the top-level schema does not match', () => {
    const raw = JSON.stringify({ foo: 'bar' })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('recovered')
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw)
    if (result.status === 'recovered') {
      expect(result.corruptedRaw).toBe(raw)
      expect(result.store.characters).toHaveLength(1)
      expect(result.store.characters[0].name).toBe('NoName')
    }
  })

  it('partially rescues characters, keeping only the valid elements', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [
        { id: 'char-1', name: 'Alice', createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'char-2', name: '' },
        'not-an-object',
      ],
      progress: {},
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.characters).toHaveLength(1)
      expect(result.store.characters[0].id).toBe('char-1')
    }
  })

  it('tolerates and preserves unknown top-level keys (forward compatibility)', () => {
    const raw = JSON.stringify({
      schemaVersion: 2,
      taskDataVersion: 'commit-2',
      characters: [],
      progress: {},
      someFutureField: 'value',
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()
    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.schemaVersion).toBe(2)
      expect(
        (result.store as unknown as Record<string, unknown>).someFutureField,
      ).toBe('value')
    }
  })

  it('drops progress entries belonging to characters that were dropped or never existed', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [
        { id: 'char-1', name: 'Alice', createdAt: '2026-01-01T00:00:00.000Z' },
      ],
      progress: {
        'char-1': { daily_a: 2 },
        'char-2': { daily_a: 1 },
      },
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.progress).toEqual({ 'char-1': { daily_a: 2 } })
    }
  })

  it('drops invalid progress values (negative or non-integer) while keeping valid ones', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [
        { id: 'char-1', name: 'Alice', createdAt: '2026-01-01T00:00:00.000Z' },
      ],
      progress: {
        'char-1': { daily_a: -1, daily_b: 1.5, daily_c: 3 },
      },
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.progress).toEqual({ 'char-1': { daily_c: 3 } })
    }
  })

  it('deduplicates characters sharing the same id, keeping the first occurrence', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [
        { id: 'char-1', name: 'Alice', createdAt: '2026-01-01T00:00:00.000Z' },
        {
          id: 'char-1',
          name: 'Duplicate',
          createdAt: '2026-01-02T00:00:00.000Z',
        },
      ],
      progress: {},
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.characters).toHaveLength(1)
      expect(result.store.characters[0].name).toBe('Alice')
    }
  })

  it('rejects a character whose id is an unsafe object key', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [
        {
          id: '__proto__',
          name: 'Evil',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        { id: 'char-1', name: 'Alice', createdAt: '2026-01-01T00:00:00.000Z' },
      ],
      progress: {},
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.characters).toHaveLength(1)
      expect(result.store.characters[0].id).toBe('char-1')
    }
  })

  it('drops progress entries keyed by an unsafe object key', () => {
    // Built as a raw JSON string (not a JS object literal) so that
    // "__proto__" becomes a genuine own key instead of setting the
    // object's prototype.
    const raw =
      '{"schemaVersion":1,"taskDataVersion":"commit-1",' +
      '"characters":[{"id":"char-1","name":"Alice","createdAt":"2026-01-01T00:00:00.000Z"}],' +
      '"progress":{"char-1":{"__proto__":3,"constructor":4,"daily_a":2}}}'
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.progress).toEqual({ 'char-1': { daily_a: 2 } })
    }
  })

  it('drops unknown top-level keys that are unsafe object keys', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [],
      progress: {},
      constructor: 'value',
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(
        Object.prototype.hasOwnProperty.call(result.store, 'constructor'),
      ).toBe(false)
    }
  })

  it('rejects a restored character name longer than 50 characters', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [
        {
          id: 'char-1',
          name: 'a'.repeat(51),
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      progress: {},
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.characters).toHaveLength(0)
    }
  })

  it('returns a readonly state when localStorage.getItem throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })

    const result = loadStore()

    expect(result.status).toBe('readonly')
  })

  it('keeps only the valid checkedAt entries that have progress', () => {
    const valid = '2026-01-01T19:00:00.000Z'
    // Raw JSON so that "__proto__" becomes a genuine own key.
    const checkedAt = `{"char-1":{"daily_a":"${valid}","daily_b":"not-a-date","no_progress":"${valid}","__proto__":"${valid}"},"char-2":{"daily_a":"${valid}"}}`
    const stored = JSON.stringify(
      storeWithCharacter({
        progress: { 'char-1': { daily_a: 2, daily_b: 1 } },
      }),
    )

    for (const { raw, expected } of [
      { raw: checkedAt, expected: { 'char-1': { daily_a: valid } } },
      { raw: '"broken"', expected: undefined },
    ]) {
      localStorage.setItem(
        STORAGE_KEY,
        `${stored.slice(0, -1)},"checkedAt":${raw}}`,
      )

      const result = loadStore()

      expect(result.status).toBe('ok')
      if (result.status === 'ok') {
        expect(result.store.checkedAt).toEqual(expected)
        expect(result.store.progress['char-1']).toEqual({
          daily_a: 2,
          daily_b: 1,
        })
      }
    }
  })

  it('round-trips a valid taskOrder through save and load', () => {
    const store = storeWithCharacter({
      progress: {},
      taskOrder: { daily: ['daily_b', 'daily_a'], weekly: ['weekly_a'] },
    })
    const saveResult = saveStore(store)
    expect(saveResult.status).toBe('ok')

    const loadResult = loadStore()
    expect(loadResult.status).toBe('ok')
    if (loadResult.status === 'ok') {
      expect(loadResult.store.taskOrder).toEqual(store.taskOrder)
    }
  })

  it('omits taskOrder entirely when it was never stored', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [],
      progress: {},
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.taskOrder).toBeUndefined()
    }
  })

  it('falls back to an absent taskOrder (without wiping the rest of the store) when a field holds the wrong type', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [
        { id: 'char-1', name: 'Alice', createdAt: '2026-01-01T00:00:00.000Z' },
      ],
      progress: { 'char-1': { daily_a: 2 } },
      taskOrder: { daily: 42, weekly: ['weekly_a'] },
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.taskOrder).toBeUndefined()
      expect(result.store.characters).toHaveLength(1)
      expect(result.store.progress).toEqual({ 'char-1': { daily_a: 2 } })
    }
  })

  it('falls back to an absent taskOrder when an array element is not a string', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [],
      progress: {},
      taskOrder: { daily: ['daily_a', 3], weekly: [] },
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.taskOrder).toBeUndefined()
    }
  })

  it('falls back to an absent taskOrder when it is a bare array instead of a { daily, weekly } object', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [],
      progress: {},
      taskOrder: ['daily_a', 'daily_b'],
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.taskOrder).toBeUndefined()
    }
  })

  it('round-trips a valid hiddenTaskIds through save and load', () => {
    const store = storeWithCharacter({
      progress: {},
      hiddenTaskIds: ['daily_a', 'weekly_a'],
    })
    const saveResult = saveStore(store)
    expect(saveResult.status).toBe('ok')

    const loadResult = loadStore()
    expect(loadResult.status).toBe('ok')
    if (loadResult.status === 'ok') {
      expect(loadResult.store.hiddenTaskIds).toEqual(store.hiddenTaskIds)
    }
  })

  it('omits hiddenTaskIds entirely when it was never stored', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [],
      progress: {},
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.hiddenTaskIds).toBeUndefined()
    }
  })

  it('falls back to an absent hiddenTaskIds (without wiping the rest of the store) when it holds the wrong type', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [
        { id: 'char-1', name: 'Alice', createdAt: '2026-01-01T00:00:00.000Z' },
      ],
      progress: { 'char-1': { daily_a: 2 } },
      hiddenTaskIds: { daily_a: true },
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.hiddenTaskIds).toBeUndefined()
      expect(result.store.characters).toHaveLength(1)
      expect(result.store.progress).toEqual({ 'char-1': { daily_a: 2 } })
    }
  })

  it('falls back to an absent hiddenTaskIds when an array element is not a string', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [],
      progress: {},
      hiddenTaskIds: ['daily_a', 3],
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.hiddenTaskIds).toBeUndefined()
    }
  })

  it('round-trips a valid detailedCountTaskIds through save and load', () => {
    const store = storeWithCharacter({
      progress: {},
      detailedCountTaskIds: ['daily_a', 'weekly_a'],
    })
    const saveResult = saveStore(store)
    expect(saveResult.status).toBe('ok')

    const loadResult = loadStore()
    expect(loadResult.status).toBe('ok')
    if (loadResult.status === 'ok') {
      expect(loadResult.store.detailedCountTaskIds).toEqual(
        store.detailedCountTaskIds,
      )
    }
  })

  it('omits detailedCountTaskIds entirely when it was never stored', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [],
      progress: {},
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.detailedCountTaskIds).toBeUndefined()
    }
  })

  it('falls back to an absent detailedCountTaskIds (without wiping the rest of the store) when it holds the wrong type', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [
        { id: 'char-1', name: 'Alice', createdAt: '2026-01-01T00:00:00.000Z' },
      ],
      progress: { 'char-1': { daily_a: 2 } },
      detailedCountTaskIds: { daily_a: true },
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.detailedCountTaskIds).toBeUndefined()
      expect(result.store.characters).toHaveLength(1)
      expect(result.store.progress).toEqual({ 'char-1': { daily_a: 2 } })
    }
  })

  it('falls back to an absent detailedCountTaskIds when an array element is not a string', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      taskDataVersion: 'commit-1',
      characters: [],
      progress: {},
      detailedCountTaskIds: ['daily_a', 3],
    })
    localStorage.setItem(STORAGE_KEY, raw)

    const result = loadStore()

    expect(result.status).toBe('ok')
    if (result.status === 'ok') {
      expect(result.store.detailedCountTaskIds).toBeUndefined()
    }
  })
})

describe('loadStore / isRegressionRaidMerged', () => {
  it.each([
    { stored: true, expected: true },
    { stored: 'true', expected: undefined },
  ])(
    'loads $stored as $expected without wiping the rest of the store',
    ({ stored, expected }) => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...sampleStore(), isRegressionRaidMerged: stored }),
      )

      const result = loadStore()

      expect(result.status).toBe('ok')
      if (result.status === 'ok') {
        expect(result.store.isRegressionRaidMerged).toBe(expected)
        expect(result.store.progress).toEqual(sampleStore().progress)
      }
    },
  )
})

describe('loadStore / customTasks', () => {
  it('keeps only valid, unique entries through load and save', () => {
    const valid = {
      id: 'custom:00000000-0000-4000-8000-000000000001',
      label: 'Fishing',
      color: 'blue',
      maxProgress: 1,
      category: 'milestone',
    }
    const recolored = {
      ...valid,
      id: 'custom:00000000-0000-4000-8000-000000000002',
      color: 'rainbow',
    }
    const daily = {
      ...valid,
      id: 'custom:00000000-0000-4000-8000-000000000003',
      category: 'daily',
    }
    const dailyPeriodStart = '2026-02-03T20:00:00.000Z'
    const stored = {
      ...storeWithCharacter({ progress: { 'char-1': { [daily.id]: 1 } } }),
      resetState: {
        dailyPeriodStart,
        weeklyPeriodStart: '2026-02-01T20:00:00.000Z',
      },
      taskOrder: { daily: [], weekly: [], milestone: [valid.id] },
      customTasks: [
        valid,
        { ...valid, label: 'duplicate' },
        { ...valid, id: 'guild_hunt' },
        { ...recolored, category: 'monthly' },
        null,
        recolored,
        daily,
      ],
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))

    const result = loadStore()

    expect(result).toMatchObject({
      status: 'ok',
      store: {
        taskOrder: stored.taskOrder,
        customTasks: [valid, { ...recolored, color: 'grey' }, daily],
        checkedAt: { 'char-1': { [daily.id]: dailyPeriodStart } },
      },
    })
  })
})

describe('loadStore / resetState migration', () => {
  const DAILY_ID = DAILY_TASKS[0].id
  const WEEKLY_ID = WEEKLY_TASKS[0].id
  const NOW = new Date('2026-02-04T10:00:00.000Z')
  const CURRENT_DAY = '2026-02-03T20:00:00.000Z'
  const CURRENT_WEEK = '2026-02-01T20:00:00.000Z'
  const PREVIOUS_DAY = '2026-02-02T20:00:00.000Z'
  const PREVIOUS_WEEK = '2026-01-25T20:00:00.000Z'
  const FUTURE = '2999-01-01T20:00:00.000Z'
  const period = (dailyPeriodStart: string, weeklyPeriodStart: string) => ({
    dailyPeriodStart,
    weeklyPeriodStart,
  })
  const ALL = [DAILY_ID, WEEKLY_ID]

  it.each([
    {
      note: 'current period',
      resetState: period(CURRENT_DAY, CURRENT_WEEK),
      unknownStamp: CURRENT_WEEK,
      expected: ALL,
    },
    {
      note: 'previous day',
      resetState: period(PREVIOUS_DAY, CURRENT_WEEK),
      unknownStamp: CURRENT_WEEK,
      expected: [WEEKLY_ID],
    },
    {
      note: 'previous week',
      resetState: period('2026-01-31T20:00:00.000Z', PREVIOUS_WEEK),
      unknownStamp: PREVIOUS_WEEK,
      expected: [],
    },
    {
      note: 'future',
      resetState: period(FUTURE, FUTURE),
      unknownStamp: FUTURE,
      expected: ALL,
    },
    {
      note: 'invalid',
      resetState: period('not-a-date', PREVIOUS_WEEK),
      unknownStamp: undefined,
      expected: ALL,
    },
    {
      note: 'none',
      resetState: undefined,
      unknownStamp: undefined,
      expected: ALL,
    },
    {
      note: 'a checkedAt newer than resetState',
      resetState: period(PREVIOUS_DAY, CURRENT_WEEK),
      checkedAt: { [DAILY_ID]: '2026-02-04T00:00:00.000Z' },
      unknownStamp: CURRENT_WEEK,
      expected: ALL,
    },
    {
      note: 'a checkedAt older than resetState',
      resetState: period(CURRENT_DAY, CURRENT_WEEK),
      checkedAt: { [DAILY_ID]: PREVIOUS_WEEK, [WEEKLY_ID]: PREVIOUS_WEEK },
      unknownStamp: CURRENT_WEEK,
      expected: ALL,
    },
  ])(
    'keeps what the previous version would have kept ($note)',
    ({ resetState, checkedAt, unknownStamp, expected }) => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          ...storeWithCharacter({
            progress: {
              'char-1': { [DAILY_ID]: 1, [WEEKLY_ID]: 1, unknown_task: 1 },
            },
          }),
          resetState,
          checkedAt: checkedAt && { 'char-1': checkedAt },
        }),
      )

      const result = loadStore()

      expect(result.status).toBe('ok')
      if (result.status !== 'ok') {
        return
      }
      const evaluated = applyResets(result.store, NOW)
      expect(Object.keys(evaluated.progress['char-1'])).toEqual([
        ...expected,
        'unknown_task',
      ])
      expect(applyResets(evaluated, NOW)).toBe(evaluated)
      expect(result.store.checkedAt?.['char-1'].unknown_task).toBe(unknownStamp)
      saveStore(evaluated)
      expect(localStorage.getItem(STORAGE_KEY)).not.toContain('resetState')
    },
  )
})

describe('backupCorruptedStore', () => {
  it('writes the corrupted raw value to the backup key', () => {
    const result = backupCorruptedStore('{not valid json')

    expect(result.status).toBe('ok')
    expect(localStorage.getItem(BACKUP_STORAGE_KEY)).toBe('{not valid json')
  })

  it('reports a failure without touching the primary key when the backup write fails', () => {
    localStorage.setItem(STORAGE_KEY, '{not valid json')

    const setItemSpy = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation((key) => {
        if (key === BACKUP_STORAGE_KEY) {
          throw new Error('QuotaExceededError')
        }
      })

    const result = backupCorruptedStore('{not valid json')

    expect(result.status).toBe('error')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{not valid json')
    expect(setItemSpy).toHaveBeenCalled()
  })
})

describe('backupPreImportStore', () => {
  it('writes the pre-import raw value to the import backup key, separate from the corruption backup key', () => {
    const result = backupPreImportStore('{"schemaVersion":1}')

    expect(result.status).toBe('ok')
    expect(localStorage.getItem(IMPORT_BACKUP_STORAGE_KEY)).toBe(
      '{"schemaVersion":1}',
    )
    expect(localStorage.getItem(BACKUP_STORAGE_KEY)).toBeNull()
  })

  it('reports a failure without touching the primary key when the backup write fails', () => {
    localStorage.setItem(STORAGE_KEY, '{"schemaVersion":1}')

    const setItemSpy = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation((key) => {
        if (key === IMPORT_BACKUP_STORAGE_KEY) {
          throw new Error('QuotaExceededError')
        }
      })

    const result = backupPreImportStore('{"schemaVersion":1}')

    expect(result.status).toBe('error')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"schemaVersion":1}')
    expect(setItemSpy).toHaveBeenCalled()
  })
})

describe('saveStore', () => {
  it('reports a failure when localStorage.setItem throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })

    const result = saveStore(sampleStore())
    expect(result.status).toBe('error')
  })
})

describe('backupResetSnapshot', () => {
  it('writes the removed progress under the reset backup key, alongside a backedUpAt timestamp', () => {
    const removedProgress = { 'char-1': { daily_a: 2 } }

    const result = backupResetSnapshot(removedProgress)

    expect(result.status).toBe('ok')
    const stored = JSON.parse(
      localStorage.getItem(RESET_BACKUP_STORAGE_KEY) ?? 'null',
    )
    expect(stored.progress).toEqual(removedProgress)
    expect(typeof stored.backedUpAt).toBe('string')
    expect(Number.isNaN(Date.parse(stored.backedUpAt))).toBe(false)
  })

  it('reports a failure without throwing when localStorage.setItem throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })

    const result = backupResetSnapshot({ 'char-1': { daily_a: 2 } })

    expect(result.status).toBe('error')
  })
})

describe('diffRemovedProgress', () => {
  it('returns the tasks that are present in the previous progress but missing in the next', () => {
    const previous = { 'char-1': { daily_a: 2, daily_b: 1 } }
    const next = { 'char-1': { daily_b: 1 } }

    expect(diffRemovedProgress(previous, next)).toEqual({
      'char-1': { daily_a: 2 },
    })
  })

  it('returns an empty object when no tasks were removed', () => {
    const previous = { 'char-1': { daily_a: 2 } }
    const next = { 'char-1': { daily_a: 2, daily_b: 1 } }

    expect(diffRemovedProgress(previous, next)).toEqual({})
  })

  it('treats a character missing entirely from the next progress as having all its tasks removed', () => {
    const previous = { 'char-1': { daily_a: 2, daily_b: 1 } }
    const next = {}

    expect(diffRemovedProgress(previous, next)).toEqual({
      'char-1': { daily_a: 2, daily_b: 1 },
    })
  })

  it('returns an empty object when both progress objects are empty', () => {
    expect(diffRemovedProgress({}, {})).toEqual({})
  })

  it('drops entries keyed by an unsafe object key', () => {
    // Built via JSON.parse of a raw string (not a JS object literal) so
    // that "__proto__" becomes a genuine own key instead of setting the
    // object's prototype.
    const previous = JSON.parse(
      '{"__proto__":{"daily_a":2},"constructor":{"daily_a":2},' +
        '"char-1":{"__proto__":3,"constructor":4,"daily_a":2}}',
    )
    const next = {}

    expect(diffRemovedProgress(previous, next)).toEqual({
      'char-1': { daily_a: 2 },
    })
  })
})

describe('diffResetProgress', () => {
  it('does not treat the entries of a removed custom task as reset', () => {
    const customTask = {
      id: 'custom:00000000-0000-4000-8000-000000000001',
      label: 'Fishing',
      color: 'blue',
      maxProgress: 1,
      category: 'daily' as const,
    }
    const previous = {
      ...storeWithCharacter({
        progress: { 'char-1': { [customTask.id]: 1, daily_a: 1 } },
      }),
      customTasks: [customTask],
    }
    const removed = storeWithCharacter({ progress: { 'char-1': {} } })

    expect(diffResetProgress(previous, removed)).toEqual({
      'char-1': { daily_a: 1 },
    })
    expect(
      diffResetProgress(previous, {
        ...removed,
        progress: { 'char-1': { daily_a: 1 } },
      }),
    ).toEqual({})
  })
})
