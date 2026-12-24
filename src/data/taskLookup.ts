import type { CustomTask } from '../store/schema'
import { DAILY_TASKS, WEEKLY_TASKS } from './projectTasksResolver'
import type { ResetCycle } from './resetConfig'
import type { Task } from './taskSchema'

export type ProjectTaskCategory = 'daily' | 'weekly'

export type TaskCategory = ProjectTaskCategory | 'milestone'

const PROJECT_TASKS_BY_CATEGORY: Record<TaskCategory, Task[]> = {
  daily: DAILY_TASKS,
  weekly: WEEKLY_TASKS,
  milestone: [],
}

const toTask = ({ category, ...customTask }: CustomTask): Task => ({
  ...customTask,
  optional: false,
  resetCycle: category === 'milestone' ? null : category,
})

export const getCategoryTasks = (
  category: TaskCategory,
  customTasks: CustomTask[] = [],
): Task[] => [
  ...PROJECT_TASKS_BY_CATEGORY[category],
  ...customTasks.filter((task) => task.category === category).map(toTask),
]

const resetCycleByProjectTaskId = new Map(
  [...DAILY_TASKS, ...WEEKLY_TASKS].map((task) => [task.id, task.resetCycle]),
)

export const getTaskResetCycle = (
  taskId: string,
  customTasks: CustomTask[] = [],
): ResetCycle | null => {
  const customTask = customTasks.find((task) => task.id === taskId)
  return customTask === undefined
    ? (resetCycleByProjectTaskId.get(taskId) ?? null)
    : toTask(customTask).resetCycle
}
