import {
  boolean,
  pgTable,
  pgEnum,
  uuid,
  text,
  timestamp,
  integer,
  jsonb,
  primaryKey,
  unique,
  index,
  check,
  bigint,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
const id = () => uuid().defaultRandom().primaryKey();
const time = () => timestamp({ withTimezone: true });
const created = () => time().notNull().defaultNow();
export const role = pgEnum("account_role", ["student", "admin"]);
export const users = pgTable("users", {
  id: id(),
  role: role().notNull().default("student"),
  display_name: text(),
  created_at: created(),
});
const user = () =>
  uuid()
    .notNull()
    .references(() => users.id);
export const identities = pgTable(
  "auth_identities",
  { issuer: text().notNull(), subject: text().notNull(), user_id: user() },
  (t) => [
    primaryKey({ columns: [t.issuer, t.subject] }),
    index().on(t.user_id),
  ],
);
export const sessions = pgTable(
  "sessions",
  {
    digest: text().primaryKey(),
    user_id: user(),
    expires_at: time().notNull(),
    created_at: created(),
  },
  (t) => [index().on(t.user_id), index().on(t.expires_at)],
);
export const roadmaps = pgTable("roadmaps", {
  archived_at: time(),
  id: id(),
  slug: text().notNull().unique(),
  title: text().notNull(),
});
export const versions = pgTable(
  "roadmap_versions",
  {
    id: id(),
    roadmap_id: uuid()
      .notNull()
      .references(() => roadmaps.id),
    version: integer().notNull(),
    published_at: time(),
  },
  (t) => [unique().on(t.roadmap_id, t.version)],
);
export const modules = pgTable(
  "modules",
  {
    id: id(),
    version_id: uuid()
      .notNull()
      .references(() => versions.id),
    position: integer().notNull(),
    title: text().notNull(),
  },
  (t) => [unique().on(t.version_id, t.position)],
);
export const lessons = pgTable("lessons", {
  archived_at: time(),
  key: text().primaryKey(),
  topic: text(),
  legacy_session: integer().unique(),
  title: text().notNull(),
  body: jsonb(),
});
const lesson = () =>
  text()
    .notNull()
    .references(() => lessons.key);
export const moduleLessons = pgTable(
  "module_lessons",
  {
    module_id: uuid()
      .notNull()
      .references(() => modules.id),
    lesson_key: lesson(),
    position: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.module_id, t.lesson_key] }),
    unique().on(t.module_id, t.position),
  ],
);
export const resources = pgTable("resources", {
  archived_at: time(),
  key: text().primaryKey(),
  kind: text().notNull(),
  title: text().notNull(),
  content: jsonb().notNull(),
});
const resource = () =>
  text()
    .notNull()
    .references(() => resources.key);
export const lessonResources = pgTable(
  "lesson_resources",
  {
    lesson_key: lesson(),
    resource_key: resource(),
    position: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.lesson_key, t.resource_key] }),
    unique().on(t.lesson_key, t.position),
  ],
);
export const enrollments = pgTable(
  "enrollments",
  {
    user_id: user(),
    version_id: uuid()
      .notNull()
      .references(() => versions.id),
    created_at: created(),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.version_id] })],
);
export const topics = pgTable("topics", {
  key: text().primaryKey(),
  title: text().notNull(),
});
export const questions = pgTable(
  "questions",
  {
    archived_at: time(),
    key: text().primaryKey(),
    topic_key: text()
      .notNull()
      .references(() => topics.key),
    title: text().notNull(),
    difficulty: text(),
    position: integer().notNull(),
    sample_slot: integer(),
    content: jsonb().notNull(),
  },
  (t) => [
    unique().on(t.topic_key, t.position),
    unique().on(t.topic_key, t.sample_slot),
    check("two_sample_slots", sql`${t.sample_slot} in (1,2)`),
  ],
);
export const questionProgress = pgTable(
  "question_progress",
  {
    user_id: user(),
    question_key: text()
      .notNull()
      .references(() => questions.key),
    saved_at: time(),
    solved_at: time(),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.question_key] })],
);
export const lessonProgress = pgTable(
  "lesson_progress",
  { user_id: user(), lesson_key: lesson(), completed_at: time().notNull() },
  (t) => [primaryKey({ columns: [t.user_id, t.lesson_key] })],
);
export const resourceProgress = pgTable(
  "resource_progress",
  { user_id: user(), resource_key: resource(), completed_at: time().notNull() },
  (t) => [primaryKey({ columns: [t.user_id, t.resource_key] })],
);
// Allocate revisions under a per-user lock when implementing incremental sync.
export const activity = pgTable(
  "activity_state",
  {
    user_id: user(),
    field: text().notNull(),
    stamp: text().notNull(),
    payload: jsonb(),
    revision: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
  },
  (t) => [
    primaryKey({ columns: [t.user_id, t.field] }),
    index().on(t.user_id, t.revision),
  ],
);
export const state = pgEnum("payment_state", [
  "pending",
  "authorized",
  "paid",
  "failed",
  "partially_refunded",
  "refunded",
  "disputed",
]);
export const orders = pgTable(
  "orders",
  {
    id: id(),
    user_id: user(),
    provider: text().notNull(),
    external_id: text(),
    request_key: text().notNull().unique(),
    amount_minor: integer().notNull(),
    currency: text().notNull(),
    status: state().notNull().default("pending"),
    created_at: created(),
  },
  (t) => [
    unique().on(t.provider, t.external_id),
    index().on(t.user_id, t.status),
    check("positive_amount", sql`${t.amount_minor}>0`),
  ],
);
export const payments = pgTable(
  "payments",
  {
    id: id(),
    order_id: uuid()
      .notNull()
      .references(() => orders.id),
    provider: text().notNull(),
    external_id: text().notNull(),
    status: state().notNull(),
    created_at: created(),
  },
  (t) => [unique().on(t.provider, t.external_id), index().on(t.order_id)],
);
export const events = pgTable(
  "payment_events",
  {
    provider: text().notNull(),
    event_id: text().notNull(),
    kind: text().notNull(),
    payment_id: uuid().references(() => payments.id),
    received_at: created(),
    processed_at: time(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.event_id] })],
);
export const entitlements = pgTable(
  "entitlements",
  {
    order_id: uuid()
      .notNull()
      .references(() => orders.id),
    product: text().notNull(),
    granted_at: created(),
    revoked_at: time(),
  },
  (t) => [primaryKey({ columns: [t.order_id, t.product] })],
);
export const audit = pgTable(
  "audit_logs",
  {
    id: id(),
    actor_id: uuid().references(() => users.id),
    action: text().notNull(),
    target: text().notNull(),
    created_at: created(),
  },
  (t) => [index().on(t.actor_id, t.created_at)],
);

export const profiles = pgTable("student_profiles", {
  user_id: user().primaryKey(),
  email: text(),
  picture: text(),
  disabled_at: time(),
  access_until: time(),
  last_login: time(),
  resume_lesson: lessonNullable(),
  resume_at: time(),
});
function lessonNullable() {
  return text().references(() => lessons.key);
}
export const attempts = pgTable(
  "question_attempts",
  {
    user_id: user(),
    request_id: uuid().notNull(),
    question_key: text()
      .notNull()
      .references(() => questions.key),
    choice: integer().notNull(),
    correct: boolean().notNull(),
    created_at: created(),
  },
  (t) => [
    primaryKey({ columns: [t.user_id, t.request_id] }),
    index().on(t.user_id, t.created_at),
    index().on(t.question_key),
  ],
);
export const watch = pgTable(
  "resource_positions",
  {
    user_id: user(),
    resource_key: resource(),
    seconds: integer().notNull(),
    updated_at: created(),
  },
  (t) => [
    primaryKey({ columns: [t.user_id, t.resource_key] }),
    check("valid_position", sql`${t.seconds} >= 0`),
  ],
);
export const days = pgTable(
  "study_days",
  {
    user_id: user(),
    day: text().notNull(),
    seconds: integer().notNull().default(0),
    last_seen: created(),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.day] })],
);

export const lessonNotes = pgTable(
  "lesson_notes",
  {
    user_id: user(),
    lesson_key: lesson(),
    body: text().notNull(),
    version: uuid().defaultRandom().notNull(),
    updated_at: created(),
  },
  (t) => [
    primaryKey({ columns: [t.user_id, t.lesson_key] }),
    check("note_length", sql`char_length(${t.body}) between 1 and 10000`),
  ],
);
