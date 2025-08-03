import { action, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import OpenAI from "openai";

const openai = new OpenAI({
  baseURL: process.env.CONVEX_OPENAI_BASE_URL,
  apiKey: process.env.CONVEX_OPENAI_API_KEY,
});

export const processVoiceInput = action({
  args: {
    transcript: v.string(),
    sttTime: v.number(),
  },
  handler: async (ctx, args) => {
    const startTime = Date.now();
    
    try {
      const completion = await openai.chat.completions.create({
        model: "gpt-4.1-nano",
        messages: [
          {
            role: "system",
            content: "You are a helpful voice assistant. Keep responses concise and conversational, under 100 words."
          },
          {
            role: "user",
            content: args.transcript
          }
        ],
        max_tokens: 150,
        temperature: 0.7,
      });

      const apiLatency = Date.now() - startTime;
      const response = completion.choices[0].message.content || "I'm sorry, I couldn't process that.";

      return {
        response,
        apiLatency,
      };
    } catch (error) {
      console.error("OpenAI API error:", error);
      return {
        response: "I'm having trouble connecting to my language model. Please try again.",
        apiLatency: Date.now() - startTime,
      };
    }
  },
});

export const saveConversation = mutation({
  args: {
    transcript: v.string(),
    response: v.string(),
    metrics: v.object({
      sttTime: v.number(),
      apiLatency: v.number(),
      ttsTime: v.number(),
      totalTime: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("User not authenticated");
    }

    await ctx.db.insert("conversations", {
      userId,
      transcript: args.transcript,
      response: args.response,
      timestamp: Date.now(),
      metrics: args.metrics,
    });
  },
});

export const getConversations = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return [];
    }

    return await ctx.db
      .query("conversations")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(20);
  },
});
