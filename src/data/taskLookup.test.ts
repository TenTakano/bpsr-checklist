import { describe, expect, it } from 'vitest'
import { getTaskResetCycle } from './taskLookup'
import { DAILY_TASKS, WEEKLY_TASKS } from './projectTasksResolver'

describe('getTaskResetCycle', () => {
  it.each([
    [DAILY_TASKS[0].id, 'daily'],
    [WEEKLY_TASKS[0].id, 'weekly'],
    ['not_a_real_task_id', null],
  ] as const)('resolves %s to %s', (taskId, expected) => {
    expect(getTaskResetCycle(taskId)).toBe(expected)
  })
})
