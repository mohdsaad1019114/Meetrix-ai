import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export interface MeetingActionItem {
  task: string;
  owner: string | null;
  deadline: string | null;
}

export type MeetingStatus = "processing" | "ready" | "error";

export const meetings = pgTable(
  "meetings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    durationS: integer("duration_s").default(0).notNull(),
    status: text("status").$type<MeetingStatus>().default("processing").notNull(),
    summary: text("summary"),
    decisions: jsonb("decisions").$type<string[]>().default([]).notNull(),
    actions: jsonb("actions")
      .$type<MeetingActionItem[]>()
      .default([])
      .notNull(),
    shareToken: text("share_token").unique(),
  },
  (table) => [index("meetings_owner_id_idx").on(table.ownerId)],
);

export const segments = pgTable(
  "segments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    speaker: text("speaker").notNull(),
    startMs: integer("start_ms").notNull(),
    endMs: integer("end_ms").notNull(),
    text: text("text").notNull(),
  },
  (table) => [index("segments_meeting_id_idx").on(table.meetingId)],
);

export const meetingsRelations = relations(meetings, ({ many }) => ({
  segments: many(segments),
}));

export const segmentsRelations = relations(segments, ({ one }) => ({
  meeting: one(meetings, {
    fields: [segments.meetingId],
    references: [meetings.id],
  }),
}));

export type Meeting = typeof meetings.$inferSelect;
export type NewMeeting = typeof meetings.$inferInsert;
export type Segment = typeof segments.$inferSelect;
export type NewSegment = typeof segments.$inferInsert;
