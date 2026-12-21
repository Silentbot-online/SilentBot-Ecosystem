import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/** Configuration is scoped to the authenticated visitor, never a browser-provided owner. */
export const controlRecords = sqliteTable("cc_records", {
  ownerId: text("owner_id").notNull(),
  kind: text("kind").notNull(),
  id: text("id").notNull(),
  projectId: text("project_id"),
  revision: integer("revision").notNull().default(1),
  body: text("body").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [
  primaryKey({ columns: [table.ownerId, table.kind, table.id] }),
  index("cc_records_owner_project").on(table.ownerId, table.projectId),
]);

/** Append-only activity. requestId is an idempotency key for authenticated writes. */
export const controlAudit = sqliteTable("cc_audit", {
  ownerId: text("owner_id").notNull(),
  id: text("id").notNull(),
  requestId: text("request_id").notNull(),
  action: text("action").notNull(),
  projectId: text("project_id"),
  resourceId: text("resource_id"),
  summary: text("summary").notNull(),
  result: text("result").notNull(),
  requestDigest: text("request_digest").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [
  primaryKey({ columns: [table.ownerId, table.id] }),
  uniqueIndex("cc_audit_owner_request").on(table.ownerId, table.requestId),
  index("cc_audit_owner_created").on(table.ownerId, table.createdAt),
]);
