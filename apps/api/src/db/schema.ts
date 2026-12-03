import { bigint, boolean, date, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { CoachAgent, ExerciseCreate, RepertoireItem, RoundType, Scorecard } from "@pgt/contracts";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  twoFactorEnabled: boolean("two_factor_enabled").default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tracks = pgTable(
  "tracks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id").references((): AnyPgColumn => tracks.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    template: text("template").notNull(),
    color: text("color").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("tracks_user_id_idx").on(table.userId)],
);

export const plans = pgTable(
  "plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    dailyCapacityMin: integer("daily_capacity_min").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("plans_user_id_name_idx").on(table.userId, table.name)],
);

export const phases = pgTable(
  "phases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    planId: uuid("plan_id").notNull().references(() => plans.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    name: text("name").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    targets: text("targets").notNull(),
    checkpoint: text("checkpoint").notNull(),
  },
  (table) => [index("phases_plan_id_idx").on(table.planId)],
);

export const planWeeks = pgTable(
  "plan_weeks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    planId: uuid("plan_id").notNull().references(() => plans.id, { onDelete: "cascade" }),
    phaseId: uuid("phase_id").notNull().references(() => phases.id, { onDelete: "cascade" }),
    weekNo: integer("week_no").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    topics: text("topics").notNull(),
  },
  (table) => [index("plan_weeks_plan_id_idx").on(table.planId)],
);

export const restDays = pgTable(
  "rest_days",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
  },
  (table) => [uniqueIndex("rest_days_user_id_date_idx").on(table.userId, table.date)],
);

export const taskStatus = pgEnum("task_status", ["open", "done", "skipped"]);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    trackId: uuid("track_id").notNull().references(() => tracks.id, { onDelete: "no action" }),
    planWeekId: uuid("plan_week_id").references(() => planWeeks.id, { onDelete: "set null" }),
    plannedDate: date("planned_date", { mode: "string" }).notNull(),
    startLocal: text("start_local"),
    minutes: integer("minutes").notNull(),
    title: text("title").notNull(),
    detail: text("detail"),
    position: integer("position").notNull(),
    status: taskStatus("status").notNull().default("open"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    originalDate: date("original_date", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("tasks_user_id_planned_date_idx").on(table.userId, table.plannedDate)],
);

export const metricDefinitions = pgTable(
  "metric_definitions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    trackId: uuid("track_id").notNull().references(() => tracks.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    label: text("label").notNull(),
    type: text("type").notNull(),
    unit: text("unit"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("metric_definitions_track_id_idx").on(table.trackId),
    uniqueIndex("metric_definitions_track_id_key_idx").on(table.trackId, table.key),
  ],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const twoFactor = pgTable(
  "two_factor",
  {
    id: text("id").primaryKey(),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    verified: boolean("verified").default(true),
    failedVerificationCount: integer("failed_verification_count").default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
  },
  (table) => [index("two_factor_user_id_idx").on(table.userId)],
);

export const passkey = pgTable(
  "passkey",
  {
    id: text("id").primaryKey(),
    name: text("name"),
    publicKey: text("public_key").notNull(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    credentialID: text("credential_id").notNull(),
    counter: integer("counter").notNull(),
    deviceType: text("device_type").notNull(),
    backedUp: boolean("backed_up").notNull(),
    transports: text("transports"),
    createdAt: timestamp("created_at", { withTimezone: true }),
    aaguid: text("aaguid"),
  },
  (table) => [index("passkey_user_id_idx").on(table.userId), index("passkey_credential_id_idx").on(table.credentialID)],
);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const cardPool = pgEnum("card_pool", ["active", "monthly"]);
export const cardSource = pgEnum("card_source", ["manual", "gap", "mock", "agent"]);
export const reviewGrade = pgEnum("review_grade", ["pass", "miss"]);
export const gapStatus = pgEnum("gap_status", ["open", "carded"]);

export const cards = pgTable(
  "cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    topic: text("topic").notNull(),
    front: text("front").notNull(),
    back: text("back").notNull(),
    step: integer("step").notNull(),
    dueOn: date("due_on", { mode: "string" }).notNull(),
    pool: cardPool("pool").notNull().default("active"),
    source: cardSource("source").notNull().default("manual"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("cards_user_id_due_on_idx").on(table.userId, table.dueOn)],
);

export const reviewLogs = pgTable("review_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  cardId: uuid("card_id").notNull().references(() => cards.id, { onDelete: "cascade" }),
  grade: reviewGrade("grade").notNull(),
  reviewedOn: date("reviewed_on", { mode: "string" }).notNull(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const gapItems = pgTable("gap_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  topic: text("topic").notNull(),
  note: text("note").notNull(),
  status: gapStatus("status").notNull().default("open"),
  cardId: uuid("card_id").references(() => cards.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const mockSessionStatus = pgEnum("mock_session_status", ["active", "completed"]);
export const mockMessageRole = pgEnum("mock_message_role", ["user", "model"]);
export const agentRunStatus = pgEnum("agent_run_status", ["ok", "error"]);
export const proposalKind = pgEnum("proposal_kind", ["cards", "scorecard", "plan", "reschedule", "track", "application", "roadmap"]);
export const proposalStatus = pgEnum("proposal_status", ["pending", "approved", "rejected"]);

export const mockSessions = pgTable(
  "mock_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    roundType: text("round_type").$type<RoundType>().notNull(),
    week: integer("week").notNull(),
    status: mockSessionStatus("status").notNull().default("active"),
    scorecard: jsonb("scorecard").$type<Scorecard>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [index("mock_sessions_user_id_created_at_idx").on(table.userId, table.createdAt)],
);

export const mockMessages = pgTable(
  "mock_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seq: integer("seq").notNull().generatedAlwaysAsIdentity(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").notNull().references(() => mockSessions.id, { onDelete: "cascade" }),
    role: mockMessageRole("role").notNull(),
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("mock_messages_session_id_seq_idx").on(table.sessionId, table.seq)],
);

export const agentRuns = pgTable(
  "agent_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    agent: text("agent").notNull(),
    tokensIn: integer("tokens_in").notNull(),
    tokensOut: integer("tokens_out").notNull(),
    model: text("model"),
    status: agentRunStatus("status").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("agent_runs_user_id_created_at_idx").on(table.userId, table.createdAt)],
);

export const proposals = pgTable(
  "proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    sourceSessionId: uuid("source_session_id").references(() => mockSessions.id, { onDelete: "set null" }),
    sourceConversationId: uuid("source_conversation_id").references(() => conversations.id, { onDelete: "set null" }),
    agent: text("agent").$type<"interviewer" | "chat" | CoachAgent>().notNull().default("interviewer"),
    kind: proposalKind("kind").notNull(),
    payload: jsonb("payload").$type<unknown>().notNull(),
    status: proposalStatus("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (table) => [index("proposals_user_id_status_idx").on(table.userId, table.status)],
);

export const guitarExercises = pgTable(
  "guitar_exercises",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").$type<ExerciseCreate["kind"]>().notNull(),
    targetBpm: integer("target_bpm").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("guitar_exercises_user_id_idx").on(table.userId)],
);

export const tempoLogs = pgTable(
  "tempo_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seq: integer("seq").notNull().generatedAlwaysAsIdentity(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    exerciseId: uuid("exercise_id").notNull().references(() => guitarExercises.id, { onDelete: "cascade" }),
    bpm: integer("bpm").notNull(),
    clean: boolean("clean").notNull(),
    loggedOn: date("logged_on", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("tempo_logs_exercise_id_seq_idx").on(table.exerciseId, table.seq)],
);

export const repertoireItems = pgTable(
  "repertoire_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    artist: text("artist").notNull(),
    status: text("status").$type<RepertoireItem["status"]>().notNull(),
    tabUrl: text("tab_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("repertoire_items_user_id_idx").on(table.userId)],
);

export const practiceSessions = pgTable(
  "practice_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seq: integer("seq").notNull().generatedAlwaysAsIdentity(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    minutes: integer("minutes").notNull(),
    note: text("note").notNull(),
    loggedOn: date("logged_on", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("practice_sessions_user_id_logged_on_idx").on(table.userId, table.loggedOn)],
);

export const coachMessages = pgTable(
  "coach_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seq: integer("seq").notNull().generatedAlwaysAsIdentity(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    agent: text("agent").notNull(),
    role: mockMessageRole("role").notNull(),
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("coach_messages_user_id_agent_seq_idx").on(table.userId, table.agent, table.seq)],
);

export const applicationStage = pgEnum("application_stage", ["wishlist", "applied", "screen", "interview", "offer", "rejected"]);

export const applications = pgTable(
  "applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    company: text("company").notNull(),
    role: text("role").notNull(),
    stage: applicationStage("stage").notNull(),
    referral: text("referral").notNull().default(""),
    notes: text("notes").notNull().default(""),
    appliedOn: date("applied_on", { mode: "string" }),
    position: integer("position").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("applications_user_id_stage_idx").on(table.userId, table.stage)],
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    useMyData: boolean("use_my_data").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("conversations_user_id_updated_at_idx").on(table.userId, table.updatedAt)],
);

export const chatMessages = pgTable(
  "chat_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seq: integer("seq").notNull().generatedAlwaysAsIdentity(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
    role: mockMessageRole("role").notNull(),
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("chat_messages_conversation_id_seq_idx").on(table.conversationId, table.seq)],
);
