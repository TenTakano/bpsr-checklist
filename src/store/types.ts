import type { Character, CustomTask, TaskOrder } from './schema'

// Store is the app's domain state type, distinct in shape from StoreSchema
// (whose characters/progress fields hold pre-validation unknown values), so
// it is hand-written here rather than derived via z.infer.
export interface Store {
  schemaVersion: number
  taskDataVersion: string | null
  characters: Character[]
  progress: Record<string, Record<string, number>>
  // When each progress entry was last written, per character and task id.
  checkedAt?: Record<string, Record<string, string>>
  taskOrder?: TaskOrder
  hiddenTaskIds?: string[]
  detailedCountTaskIds?: string[]
  isRegressionRaidMerged?: boolean
  customTasks?: CustomTask[]
}
