import { addDays } from "../../planning/index.js";

const RECALL_WINDOW_DAYS = 30;

type CardRow = { id: string; topic: string; dueOn: string };
type LogRow = { cardId: string; grade: "pass" | "miss"; reviewedOn: string };

const passRatio = (logs: LogRow[]) => logs.filter((log) => log.grade === "pass").length / logs.length;

export const revisionHealth = (logs: LogRow[], cards: CardRow[], today: string) => {
  const windowStart = addDays(today, -(RECALL_WINDOW_DAYS - 1));
  const recent = logs.filter((log) => log.reviewedOn >= windowStart && log.reviewedOn <= today);
  const topicOf = new Map(cards.map((card) => [card.id, card.topic]));
  const logsByTopic = new Map<string, LogRow[]>();
  for (const log of recent) {
    const topic = topicOf.get(log.cardId);
    if (topic) logsByTopic.set(topic, [...(logsByTopic.get(topic) ?? []), log]);
  }
  return {
    due: cards.filter((card) => card.dueOn === today).length,
    overdue: cards.filter((card) => card.dueOn < today).length,
    recall30d: recent.length ? passRatio(recent) : null,
    byTopic: [...logsByTopic]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([topic, topicLogs]) => ({ topic, recall: passRatio(topicLogs), reviews: topicLogs.length })),
  };
};
