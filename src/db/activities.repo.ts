import { createId } from '@/shared/utils/id';
import { MAX_AMOUNT_PAISE } from '@/shared/utils/money';

import { getSetting, setSetting } from './app-settings.repo';
import { bumpDataVersion } from './data-version';
import { db } from './sql-adapter';
import { SPEND_EXPR } from './transactions.repo';
import { CATEGORY_TINTS, type Activity, type ActivitySummary, type CategoryTint } from './types';

// The AI answers "None" when no activity fits, so no activity can have that name.
export const NO_ACTIVITY_NAME = 'None';
export const MAX_ACTIVITY_NAME_LENGTH = 30;
const ONGOING_KEY = 'activity.ongoing';

interface ActivityRecord {
  id: string;
  name: string;
  icon: string;
  tint: string;
  description: string;
  budgetPaise: number | null;
  done: number;
  createdAt: number;
}

interface SummaryRecord extends ActivityRecord {
  totalPaise: number;
  count: number;
  firstAt: number | null;
  lastAt: number | null;
}

const ACTIVITY_COLUMNS = `a.id, a.name, a.icon, a.tint, a.description, a.budget_paise AS budgetPaise, a.done,
  a.created_at AS createdAt`;

function toTint(value: string): CategoryTint {
  return (CATEGORY_TINTS as readonly string[]).includes(value) ? (value as CategoryTint) : 'slate';
}

function toActivity(record: ActivityRecord): Activity {
  return {
    id: record.id,
    name: record.name,
    icon: record.icon,
    tint: toTint(record.tint),
    description: record.description,
    budgetPaise: record.budgetPaise,
    done: record.done === 1,
    createdAt: record.createdAt,
  };
}

// Activities with their totals. Open ones first, then the most recently used.
export function listActivitySummaries(options: { includeDone?: boolean } = {}): ActivitySummary[] {
  const where = options.includeDone ? '' : 'WHERE a.done = 0';
  return db()
    .all<SummaryRecord>(
      `SELECT ${ACTIVITY_COLUMNS},
              COALESCE(SUM(${SPEND_EXPR}), 0) AS totalPaise, COUNT(t.id) AS count,
              MIN(t.occurred_at) AS firstAt, MAX(t.occurred_at) AS lastAt
       FROM activities a
       LEFT JOIN transactions t ON t.activity_id = a.id
       ${where}
       GROUP BY a.id
       ORDER BY a.done, COALESCE(MAX(t.occurred_at), a.created_at) DESC, a.name`,
    )
    .map((record) => ({
      ...toActivity(record),
      totalPaise: record.totalPaise,
      count: record.count,
      firstAt: record.firstAt,
      lastAt: record.lastAt,
    }));
}

// Open activities, most recently used first: the order of pickers and the AI list.
export function listActivities(): Activity[] {
  return listActivitySummaries().map(({ id, name, icon, tint, description, budgetPaise, done, createdAt }) => ({
    id,
    name,
    icon,
    tint,
    description,
    budgetPaise,
    done,
    createdAt,
  }));
}

export function getActivity(id: string): Activity | null {
  const record = db().get<ActivityRecord>(`SELECT ${ACTIVITY_COLUMNS} FROM activities a WHERE a.id = ?`, [id]);
  return record ? toActivity(record) : null;
}

export function getActivitySummary(id: string): ActivitySummary | null {
  return listActivitySummaries({ includeDone: true }).find((summary) => summary.id === id) ?? null;
}

export interface ActivityInput {
  name: string;
  icon: string;
  tint: CategoryTint;
  description?: string;
  budgetPaise?: number | null;
}

export class ActivityNameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ActivityNameError';
  }
}

function cleanName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ').slice(0, MAX_ACTIVITY_NAME_LENGTH);
  if (!trimmed) {
    throw new ActivityNameError('Give the activity a name.');
  }
  if (trimmed.toLowerCase() === NO_ACTIVITY_NAME.toLowerCase()) {
    throw new ActivityNameError(`"${NO_ACTIVITY_NAME}" cannot be an activity name.`);
  }
  return trimmed;
}

function assertNameFree(name: string, exceptId?: string): void {
  const clash = db().get<{ id: string }>('SELECT id FROM activities WHERE name = ? COLLATE NOCASE AND id != ?', [name, exceptId ?? '']);
  if (clash) {
    throw new ActivityNameError(`An activity named "${name}" already exists.`);
  }
}

function cleanBudget(budgetPaise: number | null | undefined): number | null {
  if (budgetPaise === null || budgetPaise === undefined) return null;
  if (!Number.isInteger(budgetPaise) || budgetPaise <= 0 || budgetPaise > MAX_AMOUNT_PAISE) {
    throw new Error(`Invalid budget: ${budgetPaise}`);
  }
  return budgetPaise;
}

export function createActivity(input: ActivityInput): Activity {
  const name = cleanName(input.name);
  assertNameFree(name);
  const id = createId();
  db().run(
    `INSERT INTO activities (id, name, icon, tint, description, budget_paise, done, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    [id, name, input.icon, input.tint, input.description?.trim() ?? '', cleanBudget(input.budgetPaise), Date.now()],
  );
  bumpDataVersion();
  const created = getActivity(id);
  if (!created) {
    throw new Error('Activity was not saved.');
  }
  return created;
}

export function updateActivity(id: string, input: ActivityInput): void {
  const name = cleanName(input.name);
  assertNameFree(name, id);
  db().run('UPDATE activities SET name = ?, icon = ?, tint = ?, description = ?, budget_paise = ? WHERE id = ?', [
    name,
    input.icon,
    input.tint,
    input.description?.trim() ?? '',
    cleanBudget(input.budgetPaise),
    id,
  ]);
  bumpDataVersion();
}

// A done activity keeps its expenses and totals but leaves pickers and the AI.
export function setActivityDone(id: string, done: boolean): void {
  db().run('UPDATE activities SET done = ? WHERE id = ?', [done ? 1 : 0, id]);
  if (done && getOngoingActivity()?.activity.id === id) {
    setOngoingActivity(null);
  }
  bumpDataVersion();
}

// Deletes the activity. Its expenses stay, with no activity.
export function deleteActivity(id: string): void {
  if (getOngoingActivity()?.activity.id === id) {
    setOngoingActivity(null);
  }
  db().transaction(() => {
    db().run('UPDATE transactions SET activity_id = NULL WHERE activity_id = ?', [id]);
    db().run('DELETE FROM activities WHERE id = ?', [id]);
  });
  bumpDataVersion();
}

// The ongoing activity ("I am on my Goa trip now"): new expenses join it
// until the user stops it. `since` lets late inputs (a bank SMS read on the
// next app open) join only when they happened after the start.
export interface OngoingActivity {
  activity: Activity;
  since: number;
}

export function getOngoingActivity(): OngoingActivity | null {
  const raw = getSetting(ONGOING_KEY);
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { id, since } = value as { id?: unknown; since?: unknown };
    if (typeof id !== 'string' || typeof since !== 'number') return null;
    const activity = getActivity(id);
    return activity && !activity.done ? { activity, since } : null;
  } catch {
    return null;
  }
}

export function setOngoingActivity(id: string | null, since = Date.now()): void {
  setSetting(ONGOING_KEY, id === null ? null : JSON.stringify({ id, since }));
}
