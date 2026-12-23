import { useMemo } from 'react'
import { getUnavailableTaskIds } from '../domain/unavailableTasks'
import { useStore } from '../store/context'

export const useHiddenTaskIds = (): string[] => {
  const { hiddenTaskIds, isRegressionRaidMerged } = useStore().store
  return useMemo(
    () => [
      ...(hiddenTaskIds ?? []),
      ...getUnavailableTaskIds({ isRegressionRaidMerged }),
    ],
    [hiddenTaskIds, isRegressionRaidMerged],
  )
}
