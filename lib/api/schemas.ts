import { z } from "zod";
import { isDateString } from "@/lib/domain/dates";
import { FREQUENCIES } from "@/lib/domain/recurrence";
import { GOAL_STATUSES } from "@/lib/domain/types";

const date = z.string().refine(isDateString, "must be a date like 2026-11-21");
const id = z.number().int().positive();
const minutes = z.number().int().min(0).max(24 * 60 * 31);
const horizon = z.enum(["year", "month", "week", "day"]);
const status = z.enum(GOAL_STATUSES);
const priority = z.number().int().min(0).max(3);

export const goalCreate = z.object({
  title: z.string().trim().min(1, "title is required").max(200),
  description: z.string().max(5000).optional(),
  horizon,
  parentId: id.nullable().optional(),
  lifeAreaId: id.nullable().optional(),
  imageId: id.nullable().optional(),
  startDate: date,
  endDate: date,
  estMinutes: minutes.optional(),
  target: z.number().positive().finite().optional(),
  current: z.number().finite().optional(),
  unit: z.string().max(40).optional(),
  status: status.optional(),
  priority: priority.optional(),
  clientOpId: z.string().min(1).max(100).optional(),
  /** Optional repeat. The goal must be a day task. */
  repeat: z
    .object({
      frequency: z.enum(FREQUENCIES),
      weekdays: z.array(z.number().int().min(1).max(7)).max(7).optional(),
      dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
      until: date.nullable().optional(),
    })
    .optional(),
});

export const goalPatch = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(5000),
    horizon,
    parentId: id.nullable(),
    lifeAreaId: id.nullable(),
    imageId: id.nullable(),
    startDate: date,
    endDate: date,
    estMinutes: minutes,
    actualMinutes: z.number().int().min(0),
    target: z.number().positive().finite(),
    current: z.number().finite(),
    unit: z.string().max(40),
    status,
    sortOrder: z.number().int(),
    priority,
  })
  .partial();

export const goalAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("complete") }),
  z.object({ action: z.literal("reopen") }),
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("skip") }),
  z.object({ action: z.literal("drop") }),
  z.object({ action: z.literal("carry"), nextWeekStart: date }),
]);

export const settingPut = z.object({ key: z.string().min(1), value: z.string() });

export const lifeAreaCreate = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().max(500).optional(),
  imageId: id.nullable().optional(),
});
export const lifeAreaPatch = z
  .object({ name: z.string().trim().min(1).max(60), description: z.string().max(500), imageId: id.nullable(), sortOrder: z.number().int(), active: z.boolean() })
  .partial();
export const lifeAreaReorder = z.object({ ids: z.array(id).min(1).max(100) });

export const imagePatch = z.object({ name: z.string().trim().min(1).max(80) });
export const bindingPut = z.object({ key: z.string(), imageId: id.nullable() });

export const recurrenceCreate = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).optional(),
  lifeAreaId: id.nullable().optional(),
  parentId: id.nullable().optional(),
  imageId: id.nullable().optional(),
  estMinutes: minutes.optional(),
  frequency: z.enum(FREQUENCIES),
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).optional(),
  dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  startDate: date,
  endDate: date.nullable().optional(),
});

const planDate = date;
export const planAccept = z.object({
  title: z.string().trim().min(1).max(200),
  moduleKey: z.string().min(1).max(40),
  lifeAreaId: id.nullable(),
  level: z.enum(["starting", "some", "experienced"]),
  context: z.string().max(2000),
  constraints: z.string().max(2000),
  startDate: planDate,
  targetDate: planDate,
  strategy: z.array(z.object({ title: z.string().max(200), detail: z.string().max(500) })).max(20),
  doneWhen: z.array(z.string().max(300)).max(20),
  metrics: z.array(z.string().max(200)).max(20),
  milestones: z.array(z.object({ title: z.string().trim().min(1).max(200), dueDate: planDate, estMinutes: minutes })).max(40),
  systems: z.array(z.object({ title: z.string().trim().min(1).max(200), perWeek: z.number().int().min(1).max(7), minutes: minutes, enabled: z.boolean() })).max(20),
  clientOpId: z.string().max(100).optional(),
});
export const systemPatch = z.object({ title: z.string().trim().min(1).max(200), perWeek: z.number().int().min(1).max(7), minutes, enabled: z.boolean() }).partial();
export const systemCreate = z.object({ title: z.string().trim().min(1).max(200), perWeek: z.number().int().min(1).max(7), minutes });

/** What the planner needs to clarify or suggest. Same shape as PlanInput. */
export const planInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  moduleKey: z.string().min(1).max(40),
  startDate: planDate,
  targetDate: planDate,
  level: z.enum(["starting", "some", "experienced"]),
  context: z.string().max(2000),
  constraints: z.string().max(2000),
  budgetMinutes: z.number().int().min(0).max(24 * 60 * 7).nullable(),
});

export const weekChoose = z.object({ goalIds: z.array(id).max(50) });
export const promiseCreate = z.object({ goalId: id });

export const listSave = z.object({ goalId: id, text: z.string().min(1, "paste your list").max(20_000), perWeek: z.number().int().min(1).max(500).optional() });
export const itemSolved = z.object({ done: z.boolean() });
