import { getCurrentPeriodStart } from '../data/resetConfig'
import { getTaskResetCycle } from '../data/taskLookup'
import { moveIdInOrder, resolveTaskOrderIds } from '../data/taskOrder'
import { moveMergedRaidToFirstSeparateRaid } from '../domain/unavailableTasks'
import type { Action } from './actions'
import { MAX_CHARACTER_NAME_LENGTH, type Character } from './schema'
import type { Store } from './types'

const normalizeName = (name: string): string | null => {
  const trimmed = name.trim()
  if (trimmed.length === 0 || trimmed.length > MAX_CHARACTER_NAME_LENGTH) {
    return null
  }
  return trimmed
}

const DUPLICATE_NAME_SUFFIX = ' のコピー'

const buildDuplicateName = (sourceName: string): string => {
  const maxSourceLength =
    MAX_CHARACTER_NAME_LENGTH - DUPLICATE_NAME_SUFFIX.length
  const truncatedSource = sourceName.slice(0, maxSourceLength)
  return `${truncatedSource}${DUPLICATE_NAME_SUFFIX}`
}

const removeCharacterEntry = <Entry>(
  entries: Record<string, Entry>,
  characterId: string,
): Record<string, Entry> => {
  const next = { ...entries }
  delete next[characterId]
  return next
}

const hasCharacter = (store: Store, id: string): boolean =>
  store.characters.some((character) => character.id === id)

export const applyResets = (store: Store, now: Date): Store => {
  const nextProgress: Store['progress'] = { ...store.progress }
  const nextCheckedAt: NonNullable<Store['checkedAt']> = { ...store.checkedAt }
  let changed = false

  for (const [characterId, taskProgress] of Object.entries(store.progress)) {
    const remaining = { ...taskProgress }
    const timestamps = { ...store.checkedAt?.[characterId] }
    let progressChanged = false
    let timestampsChanged = false

    for (const taskId of Object.keys(taskProgress)) {
      const resetCycle = getTaskResetCycle(taskId)
      if (resetCycle === null) {
        continue
      }
      const checkedAt = timestamps[taskId]
      const checkedTime =
        checkedAt === undefined ? undefined : Date.parse(checkedAt)
      if (
        checkedTime !== undefined &&
        checkedTime < Date.parse(getCurrentPeriodStart(resetCycle, now))
      ) {
        delete remaining[taskId]
        delete timestamps[taskId]
        progressChanged = true
        timestampsChanged = true
      } else if (checkedTime === undefined || checkedTime > now.getTime()) {
        timestamps[taskId] = now.toISOString()
        timestampsChanged = true
      }
    }

    if (progressChanged) {
      nextProgress[characterId] = remaining
    }
    if (timestampsChanged) {
      nextCheckedAt[characterId] = timestamps
      changed = true
    }
  }

  if (!changed) {
    return store
  }
  return { ...store, progress: nextProgress, checkedAt: nextCheckedAt }
}

export const reducer = (store: Store, action: Action): Store => {
  switch (action.type) {
    case 'addCharacter': {
      const name = normalizeName(action.name)
      if (name === null) {
        return store
      }
      const character: Character = {
        id: crypto.randomUUID(),
        name,
        createdAt: new Date().toISOString(),
      }
      return {
        ...store,
        characters: [...store.characters, character],
      }
    }

    case 'renameCharacter': {
      const name = normalizeName(action.name)
      if (name === null) {
        return store
      }
      if (!hasCharacter(store, action.id)) {
        return store
      }
      return {
        ...store,
        characters: store.characters.map((character) =>
          character.id === action.id ? { ...character, name } : character,
        ),
      }
    }

    case 'duplicateCharacter': {
      const source = store.characters.find(
        (character) => character.id === action.id,
      )
      if (source === undefined) {
        return store
      }
      const character: Character = {
        id: crypto.randomUUID(),
        name: buildDuplicateName(source.name),
        createdAt: new Date().toISOString(),
      }
      const sourceProgress = store.progress[source.id] ?? {}
      const sourceCheckedAt = store.checkedAt?.[source.id]
      return {
        ...store,
        characters: [...store.characters, character],
        progress: {
          ...store.progress,
          [character.id]: { ...sourceProgress },
        },
        checkedAt:
          sourceCheckedAt === undefined
            ? store.checkedAt
            : { ...store.checkedAt, [character.id]: { ...sourceCheckedAt } },
      }
    }

    case 'removeCharacter': {
      if (!hasCharacter(store, action.id)) {
        return store
      }
      return {
        ...store,
        characters: store.characters.filter(
          (character) => character.id !== action.id,
        ),
        progress: removeCharacterEntry(store.progress, action.id),
        checkedAt:
          store.checkedAt === undefined
            ? undefined
            : removeCharacterEntry(store.checkedAt, action.id),
      }
    }

    case 'setProgress': {
      if (!Number.isInteger(action.value) || action.value < 0) {
        return store
      }
      if (!hasCharacter(store, action.characterId)) {
        return store
      }
      const now = new Date()
      const resetApplied = applyResets(store, now)
      return {
        ...resetApplied,
        progress: {
          ...resetApplied.progress,
          [action.characterId]: {
            ...resetApplied.progress[action.characterId],
            [action.taskId]: action.value,
          },
        },
        checkedAt: {
          ...resetApplied.checkedAt,
          [action.characterId]: {
            ...resetApplied.checkedAt?.[action.characterId],
            [action.taskId]: now.toISOString(),
          },
        },
      }
    }

    case 'evaluateReset': {
      return applyResets(store, action.now)
    }

    case 'moveTask': {
      const currentOrder = resolveTaskOrderIds(
        action.section,
        store.taskOrder?.[action.section],
      )
      const nextOrder = moveIdInOrder(
        currentOrder,
        action.taskId,
        action.toIndex,
      )
      if (nextOrder === currentOrder) {
        return store
      }
      const dailyOrder =
        action.section === 'daily'
          ? nextOrder
          : resolveTaskOrderIds('daily', store.taskOrder?.daily)
      const weeklyOrder =
        action.section === 'weekly'
          ? nextOrder
          : resolveTaskOrderIds('weekly', store.taskOrder?.weekly)
      return {
        ...store,
        taskOrder: { daily: dailyOrder, weekly: weeklyOrder },
      }
    }

    case 'setTaskHidden': {
      const currentHiddenTaskIds = store.hiddenTaskIds ?? []
      const isHidden = currentHiddenTaskIds.includes(action.taskId)
      if (action.hidden === isHidden) {
        return store
      }
      const hiddenTaskIds = action.hidden
        ? [...currentHiddenTaskIds, action.taskId]
        : currentHiddenTaskIds.filter((id) => id !== action.taskId)
      return { ...store, hiddenTaskIds }
    }

    case 'setTaskDetailedCount': {
      const currentDetailedCountTaskIds = store.detailedCountTaskIds ?? []
      const isDetailed = currentDetailedCountTaskIds.includes(action.taskId)
      if (action.detailed === isDetailed) {
        return store
      }
      const detailedCountTaskIds = action.detailed
        ? [...currentDetailedCountTaskIds, action.taskId]
        : currentDetailedCountTaskIds.filter((id) => id !== action.taskId)
      return { ...store, detailedCountTaskIds }
    }

    case 'setRegressionRaidMerged': {
      if (action.merged === (store.isRegressionRaidMerged ?? false)) {
        return store
      }
      const taskOrder =
        action.merged && store.taskOrder !== undefined
          ? {
              ...store.taskOrder,
              weekly: moveMergedRaidToFirstSeparateRaid(store.taskOrder.weekly),
            }
          : store.taskOrder
      return { ...store, isRegressionRaidMerged: action.merged, taskOrder }
    }
  }
}
