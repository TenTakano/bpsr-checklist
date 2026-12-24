import type { Character, CustomTask } from '../store/schema'
import type { Store } from '../store/types'

export const emptyStore = (): Store => ({
  schemaVersion: 1,
  taskDataVersion: 'test-commit',
  characters: [],
  progress: {},
})

// Friday: every weekday-limited task is playable.
export const ALL_TASKS_WEEKDAY = 5

export const DEFAULT_CHARACTER: Character = {
  id: 'char-1',
  name: 'Alice',
  createdAt: '2026-01-01T00:00:00.000Z',
}

export const customTask = (
  category: CustomTask['category'],
  overrides: Partial<CustomTask> = {},
): CustomTask => ({
  id: `custom:${category}`,
  label: `Custom ${category}`,
  color: 'grey',
  maxProgress: 1,
  category,
  ...overrides,
})

export const storeWithCharacter = (
  overrides: Partial<
    Pick<
      Store,
      | 'characters'
      | 'progress'
      | 'checkedAt'
      | 'taskOrder'
      | 'hiddenTaskIds'
      | 'detailedCountTaskIds'
      | 'isRegressionRaidMerged'
      | 'customTasks'
    >
  > = {},
): Store => ({
  schemaVersion: 1,
  taskDataVersion: 'test-commit',
  characters: [DEFAULT_CHARACTER],
  progress: {},
  ...overrides,
})
