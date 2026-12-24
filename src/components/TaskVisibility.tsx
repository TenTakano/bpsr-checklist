import type { ReactNode } from 'react'
import { formatAvailableWeekdays, getTaskLabel } from '../data/taskLabel'
import type { TaskCategory } from '../data/taskLookup'
import type { Task } from '../data/taskSchema'
import { getUnselectedRaidTaskIds } from '../domain/unavailableTasks'
import { useCategoryTasks } from '../hooks/useCategoryTasks'
import {
  setRegressionRaidMerged,
  setTaskDetailedCount,
  setTaskHidden,
} from '../store/actions'
import { useStore, type StoreContextValue } from '../store/context'
import { CATEGORY_TITLES } from './messages'

type Dispatch = StoreContextValue['dispatch']

export function TaskVisibility() {
  const { store, status, dispatch } = useStore()
  const categoryTasks = useCategoryTasks()
  const isReadOnly = status === 'readonly'
  const hiddenTaskIds = new Set(store.hiddenTaskIds ?? [])
  const detailedCountTaskIds = new Set(store.detailedCountTaskIds ?? [])
  const unselectedRaidTaskIds = getUnselectedRaidTaskIds(store)
  const listedTasks = (tasks: Task[]) =>
    tasks.filter((task) => !unselectedRaidTaskIds.has(task.id))

  return (
    <section aria-label="タスク表示" className="task-visibility">
      <h3 className="modal-section-title">タスク表示</h3>
      <TaskVisibilitySection
        title={CATEGORY_TITLES.daily}
        category="daily"
        tasks={listedTasks(categoryTasks.daily)}
        hiddenTaskIds={hiddenTaskIds}
        detailedCountTaskIds={detailedCountTaskIds}
        isReadOnly={isReadOnly}
        dispatch={dispatch}
      />
      <TaskVisibilitySection
        title={CATEGORY_TITLES.weekly}
        category="weekly"
        tasks={listedTasks(categoryTasks.weekly)}
        hiddenTaskIds={hiddenTaskIds}
        detailedCountTaskIds={detailedCountTaskIds}
        isReadOnly={isReadOnly}
        dispatch={dispatch}
      >
        <div className="task-visibility-item">
          <input
            id="merge-regression-raid"
            type="checkbox"
            className="checkbox-input"
            checked={store.isRegressionRaidMerged ?? false}
            disabled={isReadOnly}
            onChange={(event) =>
              dispatch(setRegressionRaidMerged(event.target.checked))
            }
          />
          <label
            htmlFor="merge-regression-raid"
            className="task-visibility-label"
          >
            回帰レイドをまとめて表示する
          </label>
        </div>
      </TaskVisibilitySection>
      {categoryTasks.milestone.length > 0 && (
        <TaskVisibilitySection
          title={CATEGORY_TITLES.milestone}
          category="milestone"
          tasks={categoryTasks.milestone}
          hiddenTaskIds={hiddenTaskIds}
          detailedCountTaskIds={detailedCountTaskIds}
          isReadOnly={isReadOnly}
          dispatch={dispatch}
        />
      )}
    </section>
  )
}

interface TaskVisibilitySectionProps {
  title: string
  category: TaskCategory
  tasks: Task[]
  hiddenTaskIds: Set<string>
  detailedCountTaskIds: Set<string>
  isReadOnly: boolean
  dispatch: Dispatch
  children?: ReactNode
}

function TaskVisibilitySection({
  title,
  category,
  tasks,
  hiddenTaskIds,
  detailedCountTaskIds,
  isReadOnly,
  dispatch,
  children,
}: TaskVisibilitySectionProps) {
  return (
    <div className="task-visibility-section">
      <h4
        id={`task-visibility-section-${category}`}
        className="modal-subsection-title"
        tabIndex={-1}
      >
        {title}
      </h4>
      {children}
      <ul className="task-visibility-list">
        {tasks.map((task) => {
          const label = getTaskLabel(task)
          const inputId = `task-visibility-${task.id}`
          const isChecked = !hiddenTaskIds.has(task.id)
          return (
            <li key={task.id} className="task-visibility-item">
              <input
                id={inputId}
                type="checkbox"
                className="checkbox-input"
                checked={isChecked}
                disabled={isReadOnly}
                onChange={(event) =>
                  dispatch(setTaskHidden(task.id, !event.target.checked))
                }
              />
              <label htmlFor={inputId} className="task-visibility-label">
                {label}
                {task.availableWeekdays !== undefined && (
                  <span className="task-visibility-detail-label">
                    {' '}
                    {formatAvailableWeekdays(task.availableWeekdays)}
                  </span>
                )}
              </label>
              {task.maxProgress >= 2 && (
                <TaskDetailedCountToggle
                  task={task}
                  label={label}
                  isChecked={detailedCountTaskIds.has(task.id)}
                  isReadOnly={isReadOnly}
                  dispatch={dispatch}
                />
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

interface TaskDetailedCountToggleProps {
  task: Task
  label: string
  isChecked: boolean
  isReadOnly: boolean
  dispatch: Dispatch
}

function TaskDetailedCountToggle({
  task,
  label,
  isChecked,
  isReadOnly,
  dispatch,
}: TaskDetailedCountToggleProps) {
  const inputId = `task-detailed-count-${task.id}`
  return (
    <span className="task-visibility-detail">
      <input
        id={inputId}
        type="checkbox"
        className="checkbox-input"
        checked={isChecked}
        disabled={isReadOnly}
        aria-label={`${label} を詳細カウント表示にする`}
        onChange={(event) =>
          dispatch(setTaskDetailedCount(task.id, event.target.checked))
        }
      />
      <label htmlFor={inputId} className="task-visibility-detail-label">
        詳細カウント表示
      </label>
    </span>
  )
}
