import { useMemo } from 'react'
import { getCategoryTasks, type TaskCategory } from '../data/taskLookup'
import type { Task } from '../data/taskSchema'
import { useStore } from '../store/context'

export const useCategoryTasks = (): Record<TaskCategory, Task[]> => {
  const {
    store: { customTasks },
  } = useStore()
  return useMemo(
    () => ({
      daily: getCategoryTasks('daily', customTasks),
      weekly: getCategoryTasks('weekly', customTasks),
      milestone: getCategoryTasks('milestone', customTasks),
    }),
    [customTasks],
  )
}
