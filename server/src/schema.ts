import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One MAGI deliberation: a question put to the three personas.
// round1 / round2 / verdict hold JSON text written by the stage actions.
export const deliberations = sqliteTable("deliberations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  question: text("question").notNull(),
  context: text("context"),
  status: text("status", {
    enum: ["analyzing", "round1", "round2", "done", "failed"],
  })
    .notNull()
    .default("analyzing"),
  round1: text("round1"),
  round2: text("round2"),
  verdict: text("verdict"),
  error: text("error"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
