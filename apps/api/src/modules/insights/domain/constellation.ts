const MASTERED_RECALL = 0.8;

type CardRow = { id: string; topic: string; pool: "active" | "monthly" };
type LogRow = { cardId: string; grade: "pass" | "miss" };

export const constellation = (cards: CardRow[], logs: LogRow[]) => {
  const topics = [...new Set(cards.map((card) => card.topic))].sort();
  return topics.map((topic) => {
    const topicCards = cards.filter((card) => card.topic === topic);
    const cardIds = new Set(topicCards.map((card) => card.id));
    const topicLogs = logs.filter((log) => cardIds.has(log.cardId));
    const recall = topicLogs.length ? topicLogs.filter((log) => log.grade === "pass").length / topicLogs.length : 0;
    return {
      topic,
      mastered: topicLogs.length > 0 && recall >= MASTERED_RECALL && topicCards.some((card) => card.pool === "monthly"),
      brightness: recall,
    };
  });
};
