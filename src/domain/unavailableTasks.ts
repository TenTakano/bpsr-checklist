import { DAILY_TASKS, WEEKLY_TASKS } from '../data/projectTasksResolver'
import type { Store } from '../store/types'

const MERGED_REGRESSION_RAID_TASK_ID = 'regression_raid'
const SEPARATE_REGRESSION_RAID_TASK_IDS = ['s1_raid', 's2_raid', 's3_raid']

export const getUnselectedRaidTaskIds = ({
  isRegressionRaidMerged,
}: Pick<Store, 'isRegressionRaidMerged'>): ReadonlySet<string> =>
  new Set(
    isRegressionRaidMerged
      ? SEPARATE_REGRESSION_RAID_TASK_IDS
      : [MERGED_REGRESSION_RAID_TASK_ID],
  )

const getOffDayTaskIds = (gameWeekday: number): string[] =>
  [...DAILY_TASKS, ...WEEKLY_TASKS]
    .filter((task) => task.availableWeekdays?.includes(gameWeekday) === false)
    .map((task) => task.id)

export const getUnavailableTaskIds = (
  store: Pick<Store, 'isRegressionRaidMerged'>,
  gameWeekday: number,
): ReadonlySet<string> =>
  new Set([
    ...getUnselectedRaidTaskIds(store),
    ...getOffDayTaskIds(gameWeekday),
  ])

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
