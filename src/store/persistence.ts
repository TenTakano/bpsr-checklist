import type { z } from 'zod'
import type { ResetCycle } from '../data/resetConfig'
import { getTaskResetCycle } from '../data/taskLookup'
import upstreamTasksDocument from '../data/upstreamTasks.json'
import {
  CharacterSchema,
  CustomTaskSchema,
  DetailedCountTaskIdsSchema,
  HiddenTaskIdsSchema,
  IsoDateTimeStringSchema,
  IsRegressionRaidMergedSchema,
  ProgressValueSchema,
  ResetStateSchema,
  StoreSchema,
  TaskOrderSchema,
  type Character,
  type CustomTask,
} from './schema'
import type { Store } from './types'

export const STORAGE_KEY = 'bpsr-checklist:store'
export const BACKUP_STORAGE_KEY = 'bpsr-checklist:store.backup'
export const RESET_BACKUP_STORAGE_KEY = 'bpsr-checklist:store.reset-backup'
export const IMPORT_BACKUP_STORAGE_KEY = 'bpsr-checklist:store.import-backup'

const DEFAULT_CHARACTER_NAME = 'NoName'

const createDefaultCharacter = (): Character => ({
  id: crypto.randomUUID(),
  name: DEFAULT_CHARACTER_NAME,
  createdAt: new Date().toISOString(),
})

export const createInitialStore = (): Store => ({
  schemaVersion: 1,
  taskDataVersion: upstreamTasksDocument.upstreamCommit,
  characters: [createDefaultCharacter()],
  progress: {},
})

export type LoadResult =
  | { status: 'ok'; store: Store }
  | { status: 'recovered'; store: Store; corruptedRaw: string }
  | { status: 'readonly' }

export type SaveResult = { status: 'ok' } | { status: 'error'; error: unknown }

const recoverFromCorruption = (raw: string): LoadResult => ({
  status: 'recovered',
  store: createInitialStore(),
  corruptedRaw: raw,
})

export const backupCorruptedStore = (raw: string): SaveResult => {
  try {
    localStorage.setItem(BACKUP_STORAGE_KEY, raw)
    return { status: 'ok' }
  } catch (error) {
    return { status: 'error', error }
  }
}

export const backupPreImportStore = (raw: string): SaveResult => {
  try {
    localStorage.setItem(IMPORT_BACKUP_STORAGE_KEY, raw)
    return { status: 'ok' }
  } catch (error) {
    return { status: 'error', error }
  }
}

const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

const rescueCharacters = (rawCharacters: unknown[]): Character[] => {
  const seenIds = new Set<string>()
  const characters: Character[] = []
  for (const candidate of rawCharacters) {
    const result = CharacterSchema.safeParse(candidate)
    if (
      !result.success ||
      seenIds.has(result.data.id) ||
      UNSAFE_OBJECT_KEYS.has(result.data.id)
    ) {
      continue
    }
    seenIds.add(result.data.id)
    characters.push(result.data)
  }
  return characters
}

const rescueProgress = (
  rawProgress: Record<string, Record<string, unknown>>,
  characters: Character[],
): Store['progress'] => {
  const characterIds = new Set(characters.map((character) => character.id))
  const progress: Store['progress'] = {}
  for (const [characterId, taskProgress] of Object.entries(rawProgress)) {
    if (!characterIds.has(characterId) || UNSAFE_OBJECT_KEYS.has(characterId)) {
      continue
    }
    const tasks: Record<string, number> = {}
    for (const [taskId, value] of Object.entries(taskProgress)) {
      if (UNSAFE_OBJECT_KEYS.has(taskId)) {
        continue
      }
      const result = ProgressValueSchema.safeParse(value)
      if (result.success) {
        tasks[taskId] = result.data
      }
    }
    progress[characterId] = tasks
  }
  return progress
}

const extraTopLevelFields = (
  data: Record<string, unknown>,
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(data).filter(
      ([key]) =>
        key !== 'characters' &&
        key !== 'progress' &&
        key !== 'resetState' &&
        key !== 'checkedAt' &&
        key !== 'taskOrder' &&
        key !== 'hiddenTaskIds' &&
        key !== 'detailedCountTaskIds' &&
        key !== 'isRegressionRaidMerged' &&
        key !== 'customTasks' &&
        !UNSAFE_OBJECT_KEYS.has(key),
    ),
  )

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const ownProperty = (value: unknown, key: string): unknown =>
  isRecord(value) && Object.hasOwn(value, key) ? value[key] : undefined

// Driven by the rescued progress, so entries without progress (and unsafe
// keys, already stripped from it) are dropped.
const rescueCheckedAt = (
  raw: unknown,
  progress: Store['progress'],
): NonNullable<Store['checkedAt']> => {
  const checkedAt: NonNullable<Store['checkedAt']> = {}
  for (const [characterId, taskProgress] of Object.entries(progress)) {
    const rawTasks = ownProperty(raw, characterId)
    const timestamps: Record<string, string> = {}
    for (const taskId of Object.keys(taskProgress)) {
      const result = IsoDateTimeStringSchema.safeParse(
        ownProperty(rawTasks, taskId),
      )
      if (result.success) {
        timestamps[taskId] = result.data
      }
    }
    if (Object.keys(timestamps).length > 0) {
      checkedAt[characterId] = timestamps
    }
  }
  return checkedAt
}

const laterTimestamp = (first: string | undefined, second: string): string =>
  first !== undefined && Date.parse(first) > Date.parse(second) ? first : second

// Data carrying resetState was last written by a version that reset by the
// last evaluated period, so every entry is at least as new as that period.
// An invalid resetState is ignored, which leaves the entries to be stamped
// (not deleted) by the next evaluation.
const migrateResetState = (
  rawResetState: unknown,
  progress: Store['progress'],
  checkedAt: NonNullable<Store['checkedAt']>,
  customTasks: Store['customTasks'],
): NonNullable<Store['checkedAt']> => {
  const resetState = ResetStateSchema.safeParse(rawResetState)
  if (!resetState.success) {
    return checkedAt
  }
  const periodStartByCycle: Record<ResetCycle, string> = {
    daily: resetState.data.dailyPeriodStart,
    weekly: resetState.data.weeklyPeriodStart,
  }
  const migrated: NonNullable<Store['checkedAt']> = {}
  for (const [characterId, taskProgress] of Object.entries(progress)) {
    migrated[characterId] = Object.fromEntries(
      Object.keys(taskProgress).map((taskId) => [
        taskId,
        laterTimestamp(
          checkedAt[characterId]?.[taskId],
          // Unknown ids get the older weekly start so that a revived task
          // does not bring back a stale check.
          periodStartByCycle[
            getTaskResetCycle(taskId, customTasks) ?? 'weekly'
          ],
        ),
      ]),
    )
  }
  return migrated
}

// An invalid taskOrder degrades to "absent" (undefined) rather than
// rejecting the whole store, so the MatrixView falls back to definition
// order instead of losing the rest of the store.
const rescueTaskOrder = (raw: unknown): Store['taskOrder'] => {
  const result = TaskOrderSchema.safeParse(raw)
  return result.success ? result.data : undefined
}

// An invalid hiddenTaskIds degrades to "absent" (undefined) rather than
// rejecting the whole store, so the MatrixView/TaskVisibility fall back to
// showing every task instead of losing the rest of the store.
const rescueHiddenTaskIds = (raw: unknown): Store['hiddenTaskIds'] => {
  const result = HiddenTaskIdsSchema.safeParse(raw)
  return result.success ? result.data : undefined
}

// An invalid detailedCountTaskIds degrades to "absent" (undefined) rather
// than rejecting the whole store, so the MatrixView/TaskVisibility fall back
// to the default checkbox display instead of losing the rest of the store.
const rescueDetailedCountTaskIds = (
  raw: unknown,
): Store['detailedCountTaskIds'] => {
  const result = DetailedCountTaskIdsSchema.safeParse(raw)
  return result.success ? result.data : undefined
}

// An invalid isRegressionRaidMerged degrades to "absent" (undefined) rather
// than rejecting the whole store, so the raids fall back to separate rows.
const rescueIsRegressionRaidMerged = (
  raw: unknown,
): Store['isRegressionRaidMerged'] => {
  const result = IsRegressionRaidMergedSchema.safeParse(raw)
  return result.success ? result.data : undefined
}

// Invalid and duplicated entries are dropped one by one so that the remaining
// custom tasks survive.
const rescueCustomTasks = (raw: unknown): Store['customTasks'] => {
  if (!Array.isArray(raw)) {
    return undefined
  }
  const customTasks = new Map<string, CustomTask>()
  for (const candidate of raw) {
    const result = CustomTaskSchema.safeParse(candidate)
    if (result.success && !customTasks.has(result.data.id)) {
      customTasks.set(result.data.id, result.data)
    }
  }
  return [...customTasks.values()]
}

export const normalizeStoreData = (
  data: z.infer<typeof StoreSchema>,
): Store => {
  const characters = rescueCharacters(data.characters)
  const progress = rescueProgress(data.progress, characters)
  const customTasks = rescueCustomTasks(data.customTasks)
  const checkedAt = migrateResetState(
    data.resetState,
    progress,
    rescueCheckedAt(data.checkedAt, progress),
    customTasks,
  )
  const taskOrder = rescueTaskOrder(data.taskOrder)
  const hiddenTaskIds = rescueHiddenTaskIds(data.hiddenTaskIds)
  const detailedCountTaskIds = rescueDetailedCountTaskIds(
    data.detailedCountTaskIds,
  )
  const isRegressionRaidMerged = rescueIsRegressionRaidMerged(
    data.isRegressionRaidMerged,
  )

  return {
    ...extraTopLevelFields(data),
    schemaVersion: data.schemaVersion,
    taskDataVersion: data.taskDataVersion,
    characters,
    progress,
    checkedAt: Object.keys(checkedAt).length > 0 ? checkedAt : undefined,
    taskOrder,
    hiddenTaskIds,
    detailedCountTaskIds,
    isRegressionRaidMerged,
    customTasks,
  }
}

export const loadStore = (): LoadResult => {
  let raw: string | null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return { status: 'readonly' }
  }
  if (raw === null) {
    return { status: 'ok', store: createInitialStore() }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return recoverFromCorruption(raw)
  }

  const topLevel = StoreSchema.safeParse(parsed)
  if (!topLevel.success) {
    return recoverFromCorruption(raw)
  }

  return { status: 'ok', store: normalizeStoreData(topLevel.data) }
}

export const saveStore = (store: Store): SaveResult => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
    return { status: 'ok' }
  } catch (error) {
    return { status: 'error', error }
  }
}

export const backupResetSnapshot = (
  removedProgress: Store['progress'],
): SaveResult => {
  try {
    localStorage.setItem(
      RESET_BACKUP_STORAGE_KEY,
      JSON.stringify({
        backedUpAt: new Date().toISOString(),
        progress: removedProgress,
      }),
    )
    return { status: 'ok' }
  } catch (error) {
    return { status: 'error', error }
  }
}

export const diffRemovedProgress = (
  previousProgress: Store['progress'],
  nextProgress: Store['progress'],
): Store['progress'] => {
  const removed: Store['progress'] = {}
  for (const [characterId, previousTasks] of Object.entries(previousProgress)) {
    if (UNSAFE_OBJECT_KEYS.has(characterId)) {
      continue
    }
    const nextTasks = nextProgress[characterId] ?? {}
    const removedTasks: Record<string, number> = {}
    for (const [taskId, value] of Object.entries(previousTasks)) {
      if (UNSAFE_OBJECT_KEYS.has(taskId)) {
        continue
      }
      if (!Object.hasOwn(nextTasks, taskId)) {
        removedTasks[taskId] = value
      }
    }
    if (Object.keys(removedTasks).length > 0) {
      removed[characterId] = removedTasks
    }
  }
  return removed
}

// Entries can only disappear from a character that still exists through a
// reset; removing a character or a custom task is not one.
export const diffResetProgress = (
  previous: Pick<Store, 'characters' | 'progress' | 'customTasks'>,
  next: Pick<Store, 'characters' | 'progress' | 'customTasks'>,
): Store['progress'] => {
  const previousIds = new Set(previous.characters.map(({ id }) => id))
  const nextIds = new Set(next.characters.map(({ id }) => id))
  const nextCustomTaskIds = new Set(next.customTasks?.map(({ id }) => id))
  const removedCustomTaskIds = new Set(
    previous.customTasks
      ?.map(({ id }) => id)
      .filter((id) => !nextCustomTaskIds.has(id)),
  )
  return Object.fromEntries(
    Object.entries(diffRemovedProgress(previous.progress, next.progress))
      .filter(([id]) => previousIds.has(id) && nextIds.has(id))
      .map(([id, tasks]): [string, Record<string, number>] => [
        id,
        Object.fromEntries(
          Object.entries(tasks).filter(
            ([taskId]) => !removedCustomTaskIds.has(taskId),
          ),
        ),
      ])
      .filter(([, tasks]) => Object.keys(tasks).length > 0),
  )
}
