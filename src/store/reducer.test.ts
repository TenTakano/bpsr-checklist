import { describe, expect, it, vi } from 'vitest'
import { DAILY_TASKS, WEEKLY_TASKS } from '../data/projectTasksResolver'
import { emptyStore, storeWithCharacter } from '../test/fixtures'
import {
  addCharacter,
  addCustomTask,
  duplicateCharacter,
  evaluateReset,
  moveTask,
  removeCharacter,
  removeCustomTask,
  renameCharacter,
  setProgress,
  setRegressionRaidMerged,
  setTaskDetailedCount,
  setTaskHidden,
  updateCustomTask,
} from './actions'
import { applyResets, reducer } from './reducer'
import { MAX_CUSTOM_TASKS, type CustomTaskInput } from './schema'

const DAILY_TASK_ID = DAILY_TASKS[0].id
const WEEKLY_TASK_ID = WEEKLY_TASKS[0].id
const DAILY_TASK_IDS = DAILY_TASKS.map((task) => task.id)

describe('reducer / addCharacter', () => {
  it('appends a character with a trimmed name', () => {
    const result = reducer(emptyStore(), addCharacter('  Alice  '))
    expect(result.characters).toHaveLength(1)
    expect(result.characters[0].name).toBe('Alice')
    expect(result.characters[0].id).toBeTruthy()
    expect(result.characters[0].createdAt).toBeTruthy()
  })

  it('rejects an empty (or whitespace-only) name', () => {
    const store = emptyStore()
    expect(reducer(store, addCharacter('   '))).toBe(store)
  })

  it('rejects a name longer than 50 characters', () => {
    const store = emptyStore()
    expect(reducer(store, addCharacter('a'.repeat(51)))).toBe(store)
  })

  it('accepts a name exactly at the 50 character limit', () => {
    const result = reducer(emptyStore(), addCharacter('a'.repeat(50)))
    expect(result.characters[0].name).toHaveLength(50)
  })
})

describe('reducer / renameCharacter', () => {
  it('renames an existing character', () => {
    const withCharacter = reducer(emptyStore(), addCharacter('Alice'))
    const id = withCharacter.characters[0].id
    const result = reducer(withCharacter, renameCharacter(id, 'Bob'))
    expect(result.characters[0].name).toBe('Bob')
  })

  it('is a no-op when the character does not exist', () => {
    const store = emptyStore()
    expect(reducer(store, renameCharacter('missing', 'Bob'))).toBe(store)
  })

  it('is a no-op when the new name is empty after trim', () => {
    const withCharacter = reducer(emptyStore(), addCharacter('Alice'))
    const id = withCharacter.characters[0].id
    const result = reducer(withCharacter, renameCharacter(id, '   '))
    expect(result).toBe(withCharacter)
  })
})

describe('reducer / duplicateCharacter', () => {
  it('duplicates a character together with its progress', () => {
    const withCharacter = reducer(emptyStore(), addCharacter('Alice'))
    const id = withCharacter.characters[0].id
    const withProgress = reducer(
      withCharacter,
      setProgress(id, DAILY_TASK_ID, 3),
    )
    const result = reducer(withProgress, duplicateCharacter(id))

    expect(result.characters).toHaveLength(2)
    const copy = result.characters[1]
    expect(copy.name).toBe('Alice のコピー')
    expect(copy.id).not.toBe(id)
    expect(result.progress[copy.id]).toEqual({ [DAILY_TASK_ID]: 3 })
    expect(result.progress[id]).toEqual({ [DAILY_TASK_ID]: 3 })
  })

  it('is a no-op when the source character does not exist', () => {
    const store = emptyStore()
    expect(reducer(store, duplicateCharacter('missing'))).toBe(store)
  })

  it('truncates the duplicated name so it never exceeds the 50 character limit', () => {
    const withCharacter = reducer(emptyStore(), addCharacter('a'.repeat(50)))
    const id = withCharacter.characters[0].id
    const result = reducer(withCharacter, duplicateCharacter(id))
    const copy = result.characters[1]
    expect(copy.name.length).toBeLessThanOrEqual(50)
    expect(copy.name).toBe(`${'a'.repeat(45)} のコピー`)
  })
})

describe('reducer / removeCharacter', () => {
  it('removes the character and its progress entry', () => {
    const withCharacter = reducer(emptyStore(), addCharacter('Alice'))
    const id = withCharacter.characters[0].id
    const withProgress = reducer(
      withCharacter,
      setProgress(id, DAILY_TASK_ID, 1),
    )
    const result = reducer(withProgress, removeCharacter(id))

    expect(result.characters).toHaveLength(0)
    expect(result.progress[id]).toBeUndefined()
  })

  it('is a no-op when the character does not exist', () => {
    const store = emptyStore()
    expect(reducer(store, removeCharacter('missing'))).toBe(store)
  })
})

describe('reducer / setProgress', () => {
  it('sets a non-negative integer progress value', () => {
    const withCharacter = reducer(emptyStore(), addCharacter('Alice'))
    const id = withCharacter.characters[0].id
    const result = reducer(withCharacter, setProgress(id, DAILY_TASK_ID, 2))
    expect(result.progress[id]).toEqual({ [DAILY_TASK_ID]: 2 })
  })

  it('preserves other task progress entries for the same character', () => {
    const withCharacter = reducer(emptyStore(), addCharacter('Alice'))
    const id = withCharacter.characters[0].id
    const first = reducer(withCharacter, setProgress(id, DAILY_TASK_ID, 1))
    const second = reducer(first, setProgress(id, WEEKLY_TASK_ID, 2))
    expect(second.progress[id]).toEqual({
      [DAILY_TASK_ID]: 1,
      [WEEKLY_TASK_ID]: 2,
    })
  })

  it('rejects negative values', () => {
    const withCharacter = reducer(emptyStore(), addCharacter('Alice'))
    const id = withCharacter.characters[0].id
    const result = reducer(withCharacter, setProgress(id, DAILY_TASK_ID, -1))
    expect(result).toBe(withCharacter)
  })

  it('rejects non-integer values', () => {
    const withCharacter = reducer(emptyStore(), addCharacter('Alice'))
    const id = withCharacter.characters[0].id
    const result = reducer(withCharacter, setProgress(id, DAILY_TASK_ID, 1.5))
    expect(result).toBe(withCharacter)
  })

  it('is a no-op when the character does not exist', () => {
    const store = emptyStore()
    expect(reducer(store, setProgress('missing', DAILY_TASK_ID, 1))).toBe(store)
  })
})

describe('reducer / moveTask', () => {
  it('creates a taskOrder from definition order and applies the move on first use', () => {
    const store = emptyStore()
    const result = reducer(store, moveTask('daily', DAILY_TASK_IDS[0], 2))

    const expectedDaily = [...DAILY_TASK_IDS]
    const [moved] = expectedDaily.splice(0, 1)
    expectedDaily.splice(2, 0, moved)

    expect(result.taskOrder?.daily).toEqual(expectedDaily)
  })

  it('leaves the other section untouched (resolved to definition order) when moving within one section', () => {
    const store = emptyStore()
    const result = reducer(store, moveTask('daily', DAILY_TASK_IDS[0], 1))
    expect(result.taskOrder?.weekly).toEqual(
      WEEKLY_TASKS.map((task) => task.id),
    )
  })

  it('moves an id within an existing stored order', () => {
    const reordered = [...DAILY_TASK_IDS].reverse()
    const store = storeWithCharacter({
      taskOrder: {
        daily: reordered,
        weekly: WEEKLY_TASKS.map((task) => task.id),
      },
    })
    const result = reducer(store, moveTask('daily', reordered[0], 3))

    const expected = [...reordered]
    const [moved] = expected.splice(0, 1)
    expected.splice(3, 0, moved)
    expect(result.taskOrder?.daily).toEqual(expected)
  })

  it('is a no-op when the taskId does not exist in the section', () => {
    const store = emptyStore()
    const result = reducer(store, moveTask('daily', 'not-a-real-task', 0))
    expect(result).toBe(store)
  })

  it('supplements a partial stored order with newly-added definition tasks before moving', () => {
    const store = storeWithCharacter({
      taskOrder: {
        daily: [DAILY_TASK_IDS[1]],
        weekly: WEEKLY_TASKS.map((task) => task.id),
      },
    })
    const result = reducer(store, moveTask('daily', DAILY_TASK_IDS[1], 1))

    const supplemented = [
      DAILY_TASK_IDS[1],
      ...DAILY_TASK_IDS.filter((id) => id !== DAILY_TASK_IDS[1]),
    ]
    const expected = [...supplemented]
    const [moved] = expected.splice(0, 1)
    expected.splice(1, 0, moved)
    expect(result.taskOrder?.daily).toEqual(expected)
  })

  it('ignores ids from a stored order that no longer exist in the definition', () => {
    const store = storeWithCharacter({
      taskOrder: {
        daily: ['ghost_task', ...DAILY_TASK_IDS],
        weekly: WEEKLY_TASKS.map((task) => task.id),
      },
    })
    // DAILY_TASK_IDS[0] resolves to index 0 once ghost_task is filtered out,
    // so it must move to a different index for the reducer to persist a
    // (ghost_task-free) taskOrder at all.
    const result = reducer(store, moveTask('daily', DAILY_TASK_IDS[0], 5))
    expect(result.taskOrder?.daily).not.toContain('ghost_task')
  })
})

describe('reducer / setTaskHidden', () => {
  it('adds a taskId to hiddenTaskIds when hiding a visible task', () => {
    const store = emptyStore()
    const result = reducer(store, setTaskHidden(DAILY_TASK_ID, true))
    expect(result.hiddenTaskIds).toEqual([DAILY_TASK_ID])
  })

  it('removes a taskId from hiddenTaskIds when unhiding it', () => {
    const store = storeWithCharacter({ hiddenTaskIds: [DAILY_TASK_ID] })
    const result = reducer(store, setTaskHidden(DAILY_TASK_ID, false))
    expect(result.hiddenTaskIds).toEqual([])
  })

  it('preserves other hidden ids untouched', () => {
    const store = storeWithCharacter({
      hiddenTaskIds: [DAILY_TASK_ID, WEEKLY_TASK_ID],
    })
    const result = reducer(store, setTaskHidden(DAILY_TASK_ID, false))
    expect(result.hiddenTaskIds).toEqual([WEEKLY_TASK_ID])
  })

  it('is a no-op when hiding a task that is already hidden', () => {
    const store = storeWithCharacter({ hiddenTaskIds: [DAILY_TASK_ID] })
    const result = reducer(store, setTaskHidden(DAILY_TASK_ID, true))
    expect(result).toBe(store)
  })

  it('is a no-op when unhiding a task that is not hidden', () => {
    const store = emptyStore()
    const result = reducer(store, setTaskHidden(DAILY_TASK_ID, false))
    expect(result).toBe(store)
  })
})

describe('reducer / setTaskDetailedCount', () => {
  it('adds a taskId to detailedCountTaskIds when enabling detailed count display', () => {
    const store = emptyStore()
    const result = reducer(store, setTaskDetailedCount(DAILY_TASK_ID, true))
    expect(result.detailedCountTaskIds).toEqual([DAILY_TASK_ID])
  })

  it('removes a taskId from detailedCountTaskIds when disabling detailed count display', () => {
    const store = storeWithCharacter({
      detailedCountTaskIds: [DAILY_TASK_ID],
    })
    const result = reducer(store, setTaskDetailedCount(DAILY_TASK_ID, false))
    expect(result.detailedCountTaskIds).toEqual([])
  })

  it('preserves other detailed count ids untouched', () => {
    const store = storeWithCharacter({
      detailedCountTaskIds: [DAILY_TASK_ID, WEEKLY_TASK_ID],
    })
    const result = reducer(store, setTaskDetailedCount(DAILY_TASK_ID, false))
    expect(result.detailedCountTaskIds).toEqual([WEEKLY_TASK_ID])
  })

  it('is a no-op when enabling detailed count display for a task that already has it enabled', () => {
    const store = storeWithCharacter({
      detailedCountTaskIds: [DAILY_TASK_ID],
    })
    const result = reducer(store, setTaskDetailedCount(DAILY_TASK_ID, true))
    expect(result).toBe(store)
  })

  it('is a no-op when disabling detailed count display for a task that does not have it enabled', () => {
    const store = emptyStore()
    const result = reducer(store, setTaskDetailedCount(DAILY_TASK_ID, false))
    expect(result).toBe(store)
  })
})

describe('reducer / setRegressionRaidMerged', () => {
  it('switches the merged display and returns the same store when unchanged', () => {
    const store = emptyStore()
    expect(reducer(store, setRegressionRaidMerged(false))).toBe(store)

    const merged = reducer(store, setRegressionRaidMerged(true))
    expect(merged.isRegressionRaidMerged).toBe(true)
    expect(reducer(merged, setRegressionRaidMerged(true))).toBe(merged)
    expect(
      reducer(merged, setRegressionRaidMerged(false)).isRegressionRaidMerged,
    ).toBe(false)
  })

  it('places the merged raid where the first separate raid is in a saved order', () => {
    for (const weekly of [
      ['s2_raid', 'orb_store', 's1_raid', 's3_raid'],
      ['s2_raid', 'orb_store', 's1_raid', 's3_raid', 'regression_raid'],
    ]) {
      const store = { ...emptyStore(), taskOrder: { daily: [], weekly } }
      expect(
        reducer(store, setRegressionRaidMerged(true)).taskOrder?.weekly,
      ).toEqual([
        'regression_raid',
        's2_raid',
        'orb_store',
        's1_raid',
        's3_raid',
      ])
    }
  })
})

describe('reducer / applyResets', () => {
  // Wednesday 19:00 JST: the daily period started at 02-03T20:00Z and the
  // weekly one at 02-01T20:00Z.
  const NOW = new Date('2026-02-04T10:00:00.000Z')
  const [dailyKept, dailyExpired, dailyUnstamped, dailyFuture] = DAILY_TASK_IDS
  const [weeklyKept, weeklyExpired] = WEEKLY_TASKS.map((task) => task.id)

  it('expires, stamps and clamps each entry by its own reset cycle', () => {
    const store = storeWithCharacter({
      progress: {
        'char-1': {
          [dailyKept]: 1,
          [dailyExpired]: 1,
          [dailyUnstamped]: 1,
          [dailyFuture]: 1,
          [weeklyKept]: 1,
          [weeklyExpired]: 1,
          unknown_task: 3,
        },
      },
      checkedAt: {
        'char-1': {
          [dailyKept]: '2026-02-03T20:00:00Z',
          [dailyExpired]: '2026-02-03T19:59:59.999Z',
          [dailyFuture]: '2999-01-01T00:00:00.000Z',
          [weeklyKept]: '2026-02-02T00:00:00.000Z',
          [weeklyExpired]: '2026-02-01T19:00:00.000Z',
          unknown_task: '2000-01-01T00:00:00.000Z',
        },
      },
    })
    const result = applyResets(store, NOW)

    expect(result.progress['char-1']).toEqual({
      [dailyKept]: 1,
      [dailyUnstamped]: 1,
      [dailyFuture]: 1,
      [weeklyKept]: 1,
      unknown_task: 3,
    })
    expect(result.checkedAt?.['char-1']).toEqual({
      [dailyKept]: '2026-02-03T20:00:00Z',
      [dailyUnstamped]: NOW.toISOString(),
      [dailyFuture]: NOW.toISOString(),
      [weeklyKept]: '2026-02-02T00:00:00.000Z',
      unknown_task: '2000-01-01T00:00:00.000Z',
    })
    expect(applyResets(result, NOW)).toBe(result)
    expect(reducer(store, evaluateReset(NOW))).toEqual(result)
  })

  it('preserves the reference of characters with nothing to reset', () => {
    const store = storeWithCharacter({
      progress: {
        'char-1': { [dailyExpired]: 2 },
        'char-2': { [weeklyKept]: 1 },
      },
      checkedAt: {
        'char-1': { [dailyExpired]: '2026-02-03T00:00:00.000Z' },
        'char-2': { [weeklyKept]: '2026-02-03T00:00:00.000Z' },
      },
    })
    const result = applyResets(store, NOW)

    expect(result.progress['char-1']).toEqual({})
    expect(result.progress['char-2']).toBe(store.progress['char-2'])
  })
})

describe('reducer / checkedAt bookkeeping', () => {
  it('stamps a write after applying due resets, and follows duplicate and remove', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-02-04T10:00:00.000Z'))
    const store = storeWithCharacter({
      progress: { 'char-1': { [DAILY_TASK_ID]: 2 } },
      checkedAt: {
        'char-1': { [DAILY_TASK_ID]: '2026-02-03T00:00:00.000Z' },
      },
    })

    const written = reducer(store, setProgress('char-1', DAILY_TASK_ID, 1))
    expect(written.progress['char-1']).toEqual({ [DAILY_TASK_ID]: 1 })
    expect(written.checkedAt?.['char-1']).toEqual({
      [DAILY_TASK_ID]: '2026-02-04T10:00:00.000Z',
    })

    const duplicated = reducer(written, duplicateCharacter('char-1'))
    const copyId = duplicated.characters[1].id
    expect(duplicated.checkedAt?.[copyId]).toEqual(
      written.checkedAt?.['char-1'],
    )

    const removed = reducer(duplicated, removeCharacter('char-1'))
    expect(Object.keys(removed.checkedAt ?? {})).toEqual([copyId])
  })
})

describe('reducer / custom tasks', () => {
  const NOW = new Date('2026-02-04T10:00:00.000Z')
  const LONG_AGO = '2000-01-01T00:00:00.000Z'
  const input: CustomTaskInput = {
    label: '  Fishing ',
    color: 'blue',
    maxProgress: 3,
    category: 'milestone',
  }

  it('stops adding at the limit', () => {
    let store = emptyStore()
    for (let count = 0; count < MAX_CUSTOM_TASKS; count += 1) {
      store = reducer(store, addCustomTask(input))
    }
    expect(store.customTasks).toHaveLength(MAX_CUSTOM_TASKS)
    expect(reducer(store, addCustomTask(input))).toBe(store)
  })

  it('keeps a check when a weekly task becomes daily', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-02-02T03:00:00.000Z'))
      const added = reducer(
        storeWithCharacter(),
        addCustomTask({ ...input, category: 'weekly' }),
      )
      const id = added.customTasks![0].id
      const checked = reducer(added, setProgress('char-1', id, 1))

      const twoDaysLater = new Date('2026-02-04T03:00:00.000Z')
      vi.setSystemTime(twoDaysLater)
      const daily = reducer(
        checked,
        updateCustomTask(id, { ...input, category: 'daily' }),
      )
      expect(applyResets(daily, twoDaysLater).progress['char-1'][id]).toBe(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('adds a validated task and ignores invalid input or unknown ids', () => {
    const added = reducer(emptyStore(), addCustomTask(input))
    const [task] = added.customTasks ?? []
    expect(task).toEqual({
      ...input,
      id: expect.stringMatching(/^custom:[0-9a-f-]{36}$/),
      label: 'Fishing',
    })
    expect(
      reducer(added, addCustomTask({ ...input, color: 'rainbow' }))
        .customTasks?.[1].color,
    ).toBe('grey')

    const invalidInputs: Partial<CustomTaskInput>[] = [
      { label: '   ' },
      { label: 'a'.repeat(51) },
      { maxProgress: 0 },
      { maxProgress: 1.5 },
      { maxProgress: 1001 },
    ]
    for (const invalid of invalidInputs) {
      const rejected = { ...input, ...invalid }
      expect(reducer(added, addCustomTask(rejected))).toBe(added)
      expect(reducer(added, updateCustomTask(task.id, rejected))).toBe(added)
    }
    expect(reducer(added, updateCustomTask('custom:missing', input))).toBe(
      added,
    )
    expect(reducer(added, removeCustomTask('custom:missing'))).toBe(added)
  })

  it('keeps progress across resets, updates and ordering, then removes every trace', () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    const added = reducer(
      reducer(storeWithCharacter(), addCustomTask(input)),
      addCustomTask(input),
    )
    const [id, otherId] = (added.customTasks ?? []).map((task) => task.id)
    const store = {
      ...added,
      progress: { 'char-1': { [id]: 3 } },
      checkedAt: { 'char-1': { [id]: LONG_AGO } },
    }
    expect(applyResets(store, NOW)).toBe(store)

    const moved = reducer(store, moveTask('milestone', otherId, 0))
    expect(moved.taskOrder?.milestone).toEqual([otherId, id])

    const daily = reducer(
      moved,
      updateCustomTask(id, { ...input, maxProgress: 2, category: 'daily' }),
    )
    expect(daily.progress['char-1']).toEqual({ [id]: 2 })
    expect(daily.checkedAt?.['char-1']).toEqual({ [id]: NOW.toISOString() })
    expect(daily.taskOrder?.milestone).toEqual([otherId])

    const reordered = reducer(daily, moveTask('daily', id, 0))
    expect(reordered.taskOrder?.daily[0]).toBe(id)
    expect(reordered.taskOrder?.milestone).toEqual([otherId])
    const tomorrow = new Date('2026-02-05T10:00:00.000Z')
    expect(applyResets(reordered, tomorrow).progress['char-1']).toEqual({})

    const removed = reducer(
      { ...reordered, hiddenTaskIds: [id], detailedCountTaskIds: [id] },
      removeCustomTask(id),
    )
    expect(removed.customTasks?.map((task) => task.id)).toEqual([otherId])
    expect(removed.progress['char-1']).toEqual({})
    expect(removed.checkedAt?.['char-1']).toEqual({})
    expect(removed.taskOrder?.daily).not.toContain(id)
    expect(removed.hiddenTaskIds).toEqual([])
    expect(removed.detailedCountTaskIds).toEqual([])
    vi.useRealTimers()
  })
})
