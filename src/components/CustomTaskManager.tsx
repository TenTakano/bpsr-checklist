import { useEffect, useRef, useState } from 'react'
import { removeCustomTask, updateCustomTask } from '../store/actions'
import { useStore } from '../store/context'
import {
  CustomTaskInputSchema,
  type CustomTask,
  type CustomTaskInput,
} from '../store/schema'
import { CustomTaskForm } from './CustomTaskForm'
import { CATEGORY_TITLES } from './messages'

export function CustomTaskManager() {
  const { store, status, dispatch } = useStore()
  const [editingId, setEditingId] = useState<string | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const editButtonRefs = useRef(new Map<string, HTMLButtonElement>())
  const returnFocusIdRef = useRef<string | null>(null)
  const isReadOnly = status === 'readonly'
  const customTasks = CustomTaskInputSchema.shape.category.options.flatMap(
    (category) =>
      (store.customTasks ?? []).filter((task) => task.category === category),
  )

  // The edit button only exists again once the form has been unmounted.
  useEffect(() => {
    if (editingId === null && returnFocusIdRef.current !== null) {
      editButtonRefs.current.get(returnFocusIdRef.current)?.focus()
      returnFocusIdRef.current = null
    }
  }, [editingId])

  const closeForm = (id: string) => {
    returnFocusIdRef.current = id
    setEditingId(null)
  }

  const handleSubmit = (id: string, values: CustomTaskInput) => {
    dispatch(updateCustomTask(id, values))
    closeForm(id)
  }

  const handleRemove = ({ id, label }: CustomTask) => {
    const confirmed = window.confirm(
      `「${label}」を削除しますか？この操作は取り消せません。`,
    )
    if (!confirmed) {
      return
    }
    dispatch(removeCustomTask(id))
    headingRef.current?.focus()
  }

  return (
    <section aria-label="カスタムタスク" className="custom-task-manager">
      <h3 ref={headingRef} className="modal-section-title" tabIndex={-1}>
        カスタムタスク
      </h3>
      {customTasks.length === 0 ? (
        <p className="character-empty">カスタムタスクはまだありません。</p>
      ) : (
        <ul className="character-list">
          {customTasks.map((task) => (
            <li key={task.id}>
              {editingId === task.id && !isReadOnly ? (
                <div className="custom-task-edit">
                  <CustomTaskForm
                    initialValues={{
                      label: task.label,
                      category: task.category,
                      maxProgress: task.maxProgress,
                      color: task.color,
                    }}
                    submitLabel="保存"
                    onSubmit={(values) => handleSubmit(task.id, values)}
                    onCancel={() => closeForm(task.id)}
                  />
                </div>
              ) : (
                <div className="character-row">
                  <div className="custom-task-summary">
                    <span className="character-name" title={task.label}>
                      {task.label}
                    </span>
                    <span className="custom-task-meta">
                      {CATEGORY_TITLES[task.category]}・{task.maxProgress}回
                    </span>
                  </div>
                  <div className="character-actions">
                    <button
                      type="button"
                      ref={(element) => {
                        if (element) {
                          editButtonRefs.current.set(task.id, element)
                        } else {
                          editButtonRefs.current.delete(task.id)
                        }
                      }}
                      className="btn"
                      aria-label={`${task.label} を編集`}
                      disabled={isReadOnly}
                      onClick={() => setEditingId(task.id)}
                    >
                      編集
                    </button>
                    <button
                      type="button"
                      className="btn btn--danger"
                      aria-label={`${task.label} を削除`}
                      disabled={isReadOnly}
                      onClick={() => handleRemove(task)}
                    >
                      削除
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
