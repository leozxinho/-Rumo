import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { todayInTimezone } from "@/lib/domain/dates";
import type { Priority, StatsDTO } from "@/lib/types";

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const rowsOf = (r: unknown): Row[] => ((r as { rows?: Row[] }).rows ?? (r as Row[]));

/**
 * Productivity statistics, computed in SQL from the real task data in the
 * user's timezone. No synthetic numbers: every figure is a count over rows.
 */
export async function getStats(userId: string, tz: string, weekStartsOn: number): Promise<StatsDTO> {
  const today = todayInTimezone(tz);
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
  const weekStart = shiftDays(today, -((dow - weekStartsOn + 7) % 7));
  const monthStart = `${today.slice(0, 8)}01`;

  const summaryQ = db.execute(sql`
    with t as (
      select status, priority, due_date, created_at, completed_at,
             (completed_at at time zone ${tz})::date as done_day,
             (created_at at time zone ${tz})::date as created_day
      from tasks where user_id = ${userId}
    ), b as (
      select ${today}::date as today, ${weekStart}::date as week_start, ${monthStart}::date as month_start
    )
    select
      count(*) filter (where done_day = b.today) as completed_today,
      count(*) filter (where done_day >= b.week_start and done_day <= b.today) as completed_week,
      count(*) filter (where done_day >= b.month_start and done_day <= b.today) as completed_month,
      count(*) filter (where created_day > b.today - 30) as created_30,
      count(*) filter (where created_day > b.today - 30 and status = 'completed') as completed_of_created_30,
      count(*) as total,
      count(*) filter (where status = 'completed') as total_completed,
      count(*) filter (where status = 'completed' and due_date is not null) as completed_with_due,
      count(*) filter (where status = 'completed' and due_date is not null and done_day <= due_date) as completed_on_time
    from t, b
  `);

  const dailyQ = db.execute(sql`
    with days as (
      select generate_series(${today}::date - 29, ${today}::date, interval '1 day')::date as d
    )
    select to_char(days.d, 'YYYY-MM-DD') as date,
      (select count(*) from tasks where user_id = ${userId} and (completed_at at time zone ${tz})::date = days.d) as completed,
      (select count(*) from tasks where user_id = ${userId} and (created_at at time zone ${tz})::date = days.d) as created
    from days order by days.d
  `);

  const weeklyQ = db.execute(sql`
    with weeks as (
      select generate_series(${weekStart}::date - 77, ${weekStart}::date, interval '7 days')::date as w
    )
    select to_char(weeks.w, 'YYYY-MM-DD') as week_start,
      (select count(*) from tasks where user_id = ${userId}
         and (completed_at at time zone ${tz})::date >= weeks.w
         and (completed_at at time zone ${tz})::date < weeks.w + 7) as completed
    from weeks order by weeks.w
  `);

  const priorityQ = db.execute(sql`
    select priority,
      count(*) filter (where status <> 'completed') as pending,
      count(*) filter (where status = 'completed') as completed
    from tasks where user_id = ${userId} group by priority
  `);

  const categoryQ = db.execute(sql`
    select t.category_id, coalesce(c.name, 'Sem categoria') as name, coalesce(c.color, '#92949E') as color,
      count(*) filter (where t.status <> 'completed') as pending,
      count(*) filter (where t.status = 'completed') as completed
    from tasks t left join categories c on c.id = t.category_id
    where t.user_id = ${userId}
    group by t.category_id, c.name, c.color
    order by count(*) desc
  `);

  const weekdayQ = db.execute(sql`
    select extract(dow from (completed_at at time zone ${tz}))::int as weekday, count(*) as completed
    from tasks where user_id = ${userId} and completed_at is not null
      and (completed_at at time zone ${tz})::date > ${today}::date - 90
    group by 1
  `);

  const daysQ = db.execute(sql`
    select distinct to_char((completed_at at time zone ${tz})::date, 'YYYY-MM-DD') as d
    from tasks where user_id = ${userId} and completed_at is not null
    order by d
  `);

  const [summary, daily, weekly, prio, cats, weekday, days] = await Promise.all([
    summaryQ,
    dailyQ,
    weeklyQ,
    priorityQ,
    categoryQ,
    weekdayQ,
    daysQ,
  ]);

  const s = rowsOf(summary)[0] ?? {};
  const { current, best } = streaks(rowsOf(days).map((r) => String(r.d)), today);
  const withDue = num(s.completed_with_due);

  const prioMap = new Map(rowsOf(prio).map((r) => [String(r.priority), r]));
  const wdMap = new Map(rowsOf(weekday).map((r) => [num(r.weekday), num(r.completed)]));

  return {
    timezone: tz,
    today,
    completedToday: num(s.completed_today),
    completedWeek: num(s.completed_week),
    completedMonth: num(s.completed_month),
    createdLast30: num(s.created_30),
    completedOfCreatedLast30: num(s.completed_of_created_30),
    totalTasks: num(s.total),
    totalCompleted: num(s.total_completed),
    onTimeRate: withDue > 0 ? num(s.completed_on_time) / withDue : null,
    currentStreak: current,
    bestStreak: best,
    daily: rowsOf(daily).map((r) => ({ date: String(r.date), completed: num(r.completed), created: num(r.created) })),
    weekly: rowsOf(weekly).map((r) => ({ weekStart: String(r.week_start), completed: num(r.completed) })),
    byPriority: (["urgent", "high", "medium", "low"] as Priority[]).map((p) => ({
      priority: p,
      pending: num(prioMap.get(p)?.pending),
      completed: num(prioMap.get(p)?.completed),
    })),
    byCategory: rowsOf(cats).map((r) => ({
      categoryId: (r.category_id as string | null) ?? null,
      name: String(r.name),
      color: String(r.color),
      pending: num(r.pending),
      completed: num(r.completed),
    })),
    byWeekday: [0, 1, 2, 3, 4, 5, 6].map((w) => ({ weekday: w, completed: wdMap.get(w) ?? 0 })),
  };
}

/** Consecutive days with at least one completion. The current streak may end today or yesterday. */
function streaks(sortedDays: string[], today: string) {
  const toNum = (d: string) => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86400000);
  const nums = sortedDays.map(toNum);
  let best = 0;
  let run = 0;
  for (let i = 0; i < nums.length; i++) {
    run = i > 0 && nums[i] === nums[i - 1] + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  const t = toNum(today);
  const set = new Set(nums);
  let cursor = set.has(t) ? t : set.has(t - 1) ? t - 1 : null;
  let current = 0;
  while (cursor !== null && set.has(cursor)) {
    current++;
    cursor--;
  }
  return { current, best };
}

function shiftDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
