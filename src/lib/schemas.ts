import { z } from "zod";

export const segmentInputSchema = z.object({
  speaker: z.string().trim().min(1).max(64),
  start_ms: z.number().int().min(0),
  end_ms: z.number().int().min(0),
  text: z.string().trim().min(1).max(20000),
});

export const createMeetingSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  duration_s: z.number().int().min(0).max(86400),
  segments: z.array(segmentInputSchema).min(1).max(5000),
});

export const actionItemSchema = z.object({
  task: z.string().trim().min(1),
  owner: z.string().trim().min(1).nullable(),
  deadline: z.string().trim().min(1).nullable(),
});

export const meetingAnalysisSchema = z.object({
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().min(1),
  decisions: z.array(z.string().trim().min(1)),
  actions: z.array(actionItemSchema),
});

export type SegmentInput = z.infer<typeof segmentInputSchema>;
export type CreateMeetingInput = z.infer<typeof createMeetingSchema>;
export type MeetingAnalysis = z.infer<typeof meetingAnalysisSchema>;
export type ActionItem = z.infer<typeof actionItemSchema>;
