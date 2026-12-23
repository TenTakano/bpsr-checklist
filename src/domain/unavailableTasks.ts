import type { Store } from '../store/types'

const MERGED_REGRESSION_RAID_TASK_ID = 'regression_raid'
const SEPARATE_REGRESSION_RAID_TASK_IDS = ['s1_raid', 's2_raid', 's3_raid']

export const getUnavailableTaskIds = ({
  isRegressionRaidMerged,
}: Pick<Store, 'isRegressionRaidMerged'>): ReadonlySet<string> =>
  new Set(
    isRegressionRaidMerged
      ? SEPARATE_REGRESSION_RAID_TASK_IDS
      : [MERGED_REGRESSION_RAID_TASK_ID],
  )

export const moveMergedRaidToFirstSeparateRaid = (
  weeklyOrder: string[],
): string[] => {
  const orderWithoutMergedRaid = weeklyOrder.filter(
    (id) => id !== MERGED_REGRESSION_RAID_TASK_ID,
  )
  const firstSeparateRaidIndex = orderWithoutMergedRaid.findIndex((id) =>
    SEPARATE_REGRESSION_RAID_TASK_IDS.includes(id),
  )
  if (firstSeparateRaidIndex === -1) {
    return weeklyOrder
  }
  return orderWithoutMergedRaid.toSpliced(
    firstSeparateRaidIndex,
    0,
    MERGED_REGRESSION_RAID_TASK_ID,
  )
}
