import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

const applicationTables = {
  conversations: defineTable({
    userId: v.id("users"),
    transcript: v.string(),
    response: v.string(),
    timestamp: v.number(),
    metrics: v.object({
      sttTime: v.number(),
      apiLatency: v.number(),
      ttsTime: v.number(),
      totalTime: v.number(),
    }),
  }).index("by_user", ["userId"]),
};

export default defineSchema({
  ...authTables,
  ...applicationTables,
});
