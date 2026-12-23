import { useMemo } from 'react'
import { getUnavailableTaskIds } from '../domain/unavailableTasks'
import { useStore } from '../store/context'

export const useHiddenTaskIds = (): string[] => {
  const { store, gameWeekday } = useStore()
  const { hiddenTaskIds, isRegressionRaidMerged } = store
  return useMemo(
    () => [
      ...(hiddenTaskIds ?? []),
      ...getUnavailableTaskIds({ isRegressionRaidMerged }, gameWeekday),
    ],
    [hiddenTaskIds, isRegressionRaidMerged, gameWeekday],
  )
}
