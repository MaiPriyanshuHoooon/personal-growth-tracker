const BUCKET_HOURS = 2;

type TaskRow = { startLocal: string | null; minutes: number; status: "open" | "done" | "skipped" };

export const timePatterns = (tasks: TaskRow[]) => {
  const buckets = Array.from({ length: 24 / BUCKET_HOURS }, (_, i) => ({ startHour: i * BUCKET_HOURS, minutes: 0 }));
  for (const task of tasks) {
    if (task.status === "done" && task.startLocal) buckets[Math.floor(Number(task.startLocal.slice(0, 2)) / BUCKET_HOURS)]!.minutes += task.minutes;
  }
  const best = buckets.reduce((leader, bucket) => (bucket.minutes > leader.minutes ? bucket : leader), buckets[0]!);
  return {
    buckets,
    bestWindow: best.minutes > 0 ? { startHour: best.startHour, endHour: best.startHour + BUCKET_HOURS } : null,
  };
};
