import { z } from 'zod'
import { isTaskColorToken } from '../data/taskColors'

export const MAX_CHARACTER_NAME_LENGTH = 50

export const CharacterSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1).max(MAX_CHARACTER_NAME_LENGTH),
  createdAt: z.string().min(1),
})

export type Character = z.infer<typeof CharacterSchema>

export const ProgressValueSchema = z.number().int().min(0)

export const IsoDateTimeStringSchema = z.iso.datetime()

export const ResetStateSchema = z.strictObject({
  dailyPeriodStart: IsoDateTimeStringSchema,
  weeklyPeriodStart: IsoDateTimeStringSchema,
})

export type ResetState = z.infer<typeof ResetStateSchema>

export const TaskOrderSchema = z.strictObject({
  daily: z.array(z.string()),
  weekly: z.array(z.string()),
  milestone: z.array(z.string()).optional(),
})

export type TaskOrder = z.infer<typeof TaskOrderSchema>

export const MAX_CUSTOM_TASK_LABEL_LENGTH = 50
// Together with the project tasks this stays within the per-list import limits
// in backup.ts, so an exported file can always be imported back.
export const MAX_CUSTOM_TASKS = 200
export const MAX_CUSTOM_TASK_PROGRESS = 1000
export const CUSTOM_TASK_ID_PREFIX = 'custom:'
export const DEFAULT_CUSTOM_TASK_COLOR = 'grey'

export const CustomTaskInputSchema = z.strictObject({
  label: z.string().trim().min(1).max(MAX_CUSTOM_TASK_LABEL_LENGTH),
  color: z.string().refine(isTaskColorToken).catch(DEFAULT_CUSTOM_TASK_COLOR),
  maxProgress: z.number().int().min(1).max(MAX_CUSTOM_TASK_PROGRESS),
  category: z.enum(['daily', 'weekly', 'milestone']),
})

export type CustomTaskInput = z.infer<typeof CustomTaskInputSchema>

export const CustomTaskSchema = CustomTaskInputSchema.extend({
  id: z.string().regex(new RegExp(`^${CUSTOM_TASK_ID_PREFIX}[0-9a-f-]{36}$`)),
})

export type CustomTask = z.infer<typeof CustomTaskSchema>

export const HiddenTaskIdsSchema = z.array(z.string())

export const DetailedCountTaskIdsSchema = z.array(z.string())

export const IsRegressionRaidMergedSchema = z.boolean()

// resetState/checkedAt/taskOrder/hiddenTaskIds/detailedCountTaskIds/
// isRegressionRaidMerged/customTasks are left as z.unknown().optional() rather than their
// dedicated schemas so an invalid value degrades to "absent" (see the rescue*
// functions in persistence.ts) instead of failing the whole top-level parse.
export const StoreSchema = z.looseObject({
  schemaVersion: z.number().int().min(1),
  taskDataVersion: z.string().min(1).nullable(),
  characters: z.array(z.unknown()),
  progress: z.record(z.string(), z.record(z.string(), z.unknown())),
  resetState: z.unknown().optional(),
  checkedAt: z.unknown().optional(),
  taskOrder: z.unknown().optional(),
  hiddenTaskIds: z.unknown().optional(),
  detailedCountTaskIds: z.unknown().optional(),
  isRegressionRaidMerged: z.unknown().optional(),
  customTasks: z.unknown().optional(),
})
