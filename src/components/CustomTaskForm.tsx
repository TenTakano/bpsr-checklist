import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { resolveTaskColor, TASK_COLOR_TOKENS } from '../data/taskColors'
import {
  CustomTaskInputSchema,
  MAX_CUSTOM_TASK_LABEL_LENGTH,
  MAX_CUSTOM_TASK_PROGRESS,
  type CustomTaskInput,
} from '../store/schema'
import { CATEGORY_TITLES } from './messages'

const COLOR_NAMES: Record<string, string> = {
  blue: '青',
  brown: '茶',
  dark_purple: '濃い紫',
  gold: '金',
  green: '緑',
  grey: '灰',
  orange: '橙',
  pearl: '真珠',
  purple: '紫',
  yellow: '黄',
}

interface CustomTaskFormProps {
  initialValues: CustomTaskInput
  submitLabel: string
  onSubmit: (values: CustomTaskInput) => void
  onCancel?: () => void
}

export function CustomTaskForm({
  initialValues,
  submitLabel,
  onSubmit,
  onCancel,
}: CustomTaskFormProps) {
  const [label, setLabel] = useState(initialValues.label)
  const [category, setCategory] = useState(initialValues.category)
  const [maxProgressText, setMaxProgressText] = useState(
    String(initialValues.maxProgress),
  )
  const [color, setColor] = useState(initialValues.color)
  const [invalidFields, setInvalidFields] = useState<PropertyKey[]>([])
  const labelInputRef = useRef<HTMLInputElement>(null)
  const id = useId()
  const isLabelInvalid = invalidFields.includes('label')
  const isMaxProgressInvalid = invalidFields.includes('maxProgress')

  useEffect(() => {
    labelInputRef.current?.focus()
  }, [])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const result = CustomTaskInputSchema.safeParse({
      label,
      category,
      maxProgress: Number(maxProgressText),
      color,
    })
    if (!result.success) {
      setInvalidFields(result.error.issues.map((issue) => issue.path[0]))
      return
    }
    onSubmit(result.data)
  }

  return (
    <form className="custom-task-form" onSubmit={handleSubmit} noValidate>
      <div className="custom-task-field">
        <label htmlFor={`${id}-label`}>名前</label>
        <input
          ref={labelInputRef}
          id={`${id}-label`}
          className="text-input"
          value={label}
          maxLength={MAX_CUSTOM_TASK_LABEL_LENGTH}
          aria-invalid={isLabelInvalid}
          aria-describedby={isLabelInvalid ? `${id}-label-error` : undefined}
          onChange={(event) => setLabel(event.target.value)}
        />
        {isLabelInvalid && (
          <p id={`${id}-label-error`} className="form-error" role="alert">
            名前を入力してください
          </p>
        )}
      </div>
      <fieldset className="custom-task-fieldset">
        <legend>カテゴリ</legend>
        {CustomTaskInputSchema.shape.category.options.map((option) => (
          <label key={option} className="custom-task-category">
            <input
              type="radio"
              className="checkbox-input"
              name={`${id}-category`}
              checked={category === option}
              onChange={() => setCategory(option)}
            />
            {CATEGORY_TITLES[option]}
          </label>
        ))}
      </fieldset>
      <div className="custom-task-field">
        <label htmlFor={`${id}-max-progress`}>回数</label>
        <input
          id={`${id}-max-progress`}
          type="number"
          className="text-input"
          min={1}
          max={MAX_CUSTOM_TASK_PROGRESS}
          value={maxProgressText}
          aria-invalid={isMaxProgressInvalid}
          aria-describedby={
            isMaxProgressInvalid ? `${id}-max-progress-error` : undefined
          }
          onChange={(event) => setMaxProgressText(event.target.value)}
        />
        {isMaxProgressInvalid && (
          <p
            id={`${id}-max-progress-error`}
            className="form-error"
            role="alert"
          >
            回数は1〜{MAX_CUSTOM_TASK_PROGRESS}の整数で入力してください
          </p>
        )}
      </div>
      <fieldset className="custom-task-fieldset">
        <legend>色</legend>
        {TASK_COLOR_TOKENS.map((token) => (
          <label
            key={token}
            className="custom-task-color"
            title={COLOR_NAMES[token]}
          >
            <input
              type="radio"
              className="visually-hidden color-swatch-input"
              name={`${id}-color`}
              aria-label={COLOR_NAMES[token]}
              checked={color === token}
              onChange={() => setColor(token)}
            />
            <span
              className="color-swatch"
              style={{ background: resolveTaskColor(token) }}
            />
          </label>
        ))}
      </fieldset>
      <div className="custom-task-form-actions">
        <button type="submit" className="btn">
          {submitLabel}
        </button>
        {onCancel !== undefined && (
          <button type="button" className="btn" onClick={onCancel}>
            キャンセル
          </button>
        )}
      </div>
    </form>
  )
}
