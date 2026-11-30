const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const parts = (isoDate: string) => {
  const [year, month, day] = isoDate.split("-").map(Number) as [number, number, number];
  return { year, month: MONTHS[month - 1]!, day };
};

export const formatDate = (isoDate: string) => {
  const { year, month, day } = parts(isoDate);
  return `${day} ${month} ${year}`;
};

export const formatDayMonth = (isoDate: string) => {
  const { month, day } = parts(isoDate);
  return `${day} ${month}`;
};

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export const percent = (ratio: number) => `${Math.round(ratio * 100)}%`;

export const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
