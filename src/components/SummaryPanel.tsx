import { useMemo } from 'react'
import type { Task } from '../data/taskSchema'
import { summarizeCategoryProgress } from '../domain/progressSummary'
import { useCategoryTasks } from '../hooks/useCategoryTasks'
import { useHiddenTaskIds } from '../hooks/useHiddenTaskIds'
import { useStore } from '../store/context'
import type { Character } from '../store/schema'
import type { Store } from '../store/types'
import { CATEGORY_TITLES } from './messages'

export function SummaryPanel() {
  const { store } = useStore()
  const hiddenTaskIds = useHiddenTaskIds()
  const categoryTasks = useCategoryTasks()

  return (
    <section aria-label="全体進捗サマリー" className="summary-panel">
      <h2 className="summary-panel-heading">全体進捗</h2>
      <SummaryRow
        title={CATEGORY_TITLES.daily}
        tasks={categoryTasks.daily}
        characters={store.characters}
        progress={store.progress}
        hiddenTaskIds={hiddenTaskIds}
      />
      <SummaryRow
        title={CATEGORY_TITLES.weekly}
        tasks={categoryTasks.weekly}
        characters={store.characters}
        progress={store.progress}
        hiddenTaskIds={hiddenTaskIds}
      />
      {categoryTasks.milestone.length > 0 && (
        <SummaryRow
          title={CATEGORY_TITLES.milestone}
          tasks={categoryTasks.milestone}
          characters={store.characters}
          progress={store.progress}
          hiddenTaskIds={hiddenTaskIds}
        />
      )}
    </section>
  )
}

interface SummaryRowProps {
  title: string
  tasks: Task[]
  characters: Character[]
  progress: Store['progress']
  hiddenTaskIds: string[] | undefined
}

function SummaryRow({
  title,
  tasks,
  characters,
  progress,
  hiddenTaskIds,
}: SummaryRowProps) {
  const summary = useMemo(
    () => summarizeCategoryProgress(tasks, characters, progress, hiddenTaskIds),
    [tasks, characters, progress, hiddenTaskIds],
  )
  const characterById = useMemo(
    () => new Map(characters.map((character) => [character.id, character])),
    [characters],
  )

  return (
    <div className="summary-row">
      <div className="summary-row-main">
        <span className="summary-row-label">{title}</span>
        <div
          className="summary-bar"
          role="progressbar"
          aria-label={`${title}の全体進捗`}
          aria-valuenow={summary.percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="summary-bar-fill"
            style={{ width: `${summary.percent}%` }}
          />
        </div>
        <span className="summary-row-count">
          {summary.completed} / {summary.total}
        </span>
      </div>
      {summary.byCharacter.length > 0 && (
        <ul className="summary-per-character">
          {summary.byCharacter.map((entry) => {
            const character = characterById.get(entry.characterId)
            const name = character?.name ?? ''
            return (
              <li
                key={entry.characterId}
                className="summary-per-character-item"
                title={name}
              >
                <span className="summary-per-character-name">{name}</span>
                <span className="summary-per-character-count">
                  {entry.completed}/{entry.total}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
