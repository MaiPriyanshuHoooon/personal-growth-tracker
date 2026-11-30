type Week = { weekNo: number; tasks: { minutes: number; status: "open" | "done" | "skipped" }[] };

const sumMinutes = (tasks: Week["tasks"]) => tasks.reduce((total, task) => total + task.minutes, 0);

export const planVsActual = (weeks: Week[]) =>
  [...weeks]
    .sort((a, b) => a.weekNo - b.weekNo)
    .map((week) => ({
      weekNo: week.weekNo,
      plannedMin: sumMinutes(week.tasks),
      doneMin: sumMinutes(week.tasks.filter((task) => task.status === "done")),
    }));
