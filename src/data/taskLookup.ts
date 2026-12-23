import { DAILY_TASKS, WEEKLY_TASKS } from './projectTasksResolver'
import type { ResetCycle } from './resetConfig'

export type TaskCategory = 'daily' | 'weekly'

const resetCycleByTaskId = new Map<string, ResetCycle>(
  [...DAILY_TASKS, ...WEEKLY_TASKS].map((task) => [task.id, task.resetCycle]),
)

export const getTaskResetCycle = (taskId: string): ResetCycle | null =>
  resetCycleByTaskId.get(taskId) ?? null
