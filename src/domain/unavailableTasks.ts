import type { Store } from '../store/types'

const MERGED_REGRESSION_RAID_TASK_IDS = ['regression_raid']
const SEPARATE_REGRESSION_RAID_TASK_IDS = ['s1_raid', 's2_raid', 's3_raid']

export const getUnavailableTaskIds = ({
  isRegressionRaidMerged,
}: Pick<Store, 'isRegressionRaidMerged'>): ReadonlySet<string> =>
  new Set(
    isRegressionRaidMerged
      ? SEPARATE_REGRESSION_RAID_TASK_IDS
      : MERGED_REGRESSION_RAID_TASK_IDS,
  )
