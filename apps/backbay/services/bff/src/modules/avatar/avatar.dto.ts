/**
 * Avatar module DTOs and Zod schemas.
 *
 * Defines types for avatar sessions, motion frames, and SSE events.
 */

import { t } from "elysia";

// -----------------------------------------------------------------------------
// ARKit Blendshapes (subset of 52 total)
// -----------------------------------------------------------------------------

export const ARKIT_BLENDSHAPE_KEYS = [
  // Brow
  "browInnerUp",
  "browDownLeft",
  "browDownRight",
  "browOuterUpLeft",
  "browOuterUpRight",
  // Eye
  "eyeLookUpLeft",
  "eyeLookUpRight",
  "eyeLookDownLeft",
  "eyeLookDownRight",
  "eyeLookInLeft",
  "eyeLookInRight",
  "eyeLookOutLeft",
  "eyeLookOutRight",
  "eyeBlinkLeft",
  "eyeBlinkRight",
  "eyeSquintLeft",
  "eyeSquintRight",
  "eyeWideLeft",
  "eyeWideRight",
  // Nose
  "noseSneerLeft",
  "noseSneerRight",
  // Cheek
  "cheekPuff",
  "cheekSquintLeft",
  "cheekSquintRight",
  // Mouth
  "mouthFunnel",
  "mouthPucker",
  "mouthLeft",
  "mouthRight",
  "mouthRollUpper",
  "mouthRollLower",
  "mouthShrugUpper",
  "mouthShrugLower",
  "mouthClose",
  "mouthSmileLeft",
  "mouthSmileRight",
  "mouthFrownLeft",
  "mouthFrownRight",
  "mouthDimpleLeft",
  "mouthDimpleRight",
  "mouthUpperUpLeft",
  "mouthUpperUpRight",
  "mouthLowerDownLeft",
  "mouthLowerDownRight",
  "mouthPressLeft",
  "mouthPressRight",
  "mouthStretchLeft",
  "mouthStretchRight",
  // Jaw
  "jawOpen",
  "jawForward",
  "jawLeft",
  "jawRight",
  // Tongue
  "tongueOut",
] as const;

export type ARKitBlendshapeKey = (typeof ARKIT_BLENDSHAPE_KEYS)[number];

// -----------------------------------------------------------------------------
// Motion Data
// -----------------------------------------------------------------------------

export const BlendshapesSchema = t.Record(t.String(), t.Number());

export type Blendshapes = Record<string, number>;

export const HeadPoseSchema = t.Tuple([t.Number(), t.Number(), t.Number()]);

export type HeadPose = [number, number, number]; // [rx, ry, rz] in radians

export const MotionDataSchema = t.Object({
  blendshapes: BlendshapesSchema,
  headPose: HeadPoseSchema,
  timestamp: t.String(),
});

export type MotionData = {
  blendshapes: Blendshapes;
  headPose: HeadPose;
  timestamp: string;
};

// -----------------------------------------------------------------------------
// Rendered Frames (Neural Avatar)
// -----------------------------------------------------------------------------

export const RenderFrameSchema = t.Object({
  image: t.String(),
  timestamp: t.String(),
  contentType: t.Optional(t.String()),
  width: t.Optional(t.Number()),
  height: t.Optional(t.Number()),
  latencyMs: t.Optional(t.Number()),
});

export type RenderFrame = {
  image: string;
  timestamp: string;
  contentType?: string;
  width?: number;
  height?: number;
  latencyMs?: number;
};

// -----------------------------------------------------------------------------
// Avatar Session
// -----------------------------------------------------------------------------

export const AvatarSessionSchema = t.Object({
  id: t.String(),
  userId: t.String(),
  streamUrl: t.String(),
  status: t.Union([
    t.Literal("active"),
    t.Literal("paused"),
    t.Literal("ended"),
  ]),
  createdAt: t.String(),
  updatedAt: t.String(),
  frameCount: t.Number(),
  lastMotion: t.Optional(MotionDataSchema),
});

export type AvatarSessionStatus = "active" | "paused" | "ended";

export type AvatarSession = {
  id: string;
  userId: string;
  streamUrl: string;
  status: AvatarSessionStatus;
  createdAt: string;
  updatedAt: string;
  frameCount: number;
  lastMotion?: MotionData;
};

// -----------------------------------------------------------------------------
// SSE Events
// -----------------------------------------------------------------------------

export const AvatarEventTypeSchema = t.Union([
  t.Literal("connected"),
  t.Literal("motion"),
  t.Literal("render"),
  t.Literal("ping"),
  t.Literal("error"),
  t.Literal("session:ended"),
]);

export type AvatarEventType =
  | "connected"
  | "motion"
  | "render"
  | "ping"
  | "error"
  | "session:ended";

export type AvatarEvent =
  | { type: "connected"; sessionId: string }
  | { type: "motion"; blendshapes: Blendshapes; headPose: HeadPose; timestamp: string }
  | ({ type: "render" } & RenderFrame)
  | { type: "ping" }
  | { type: "error"; message: string }
  | { type: "session:ended"; sessionId: string };

// -----------------------------------------------------------------------------
// Request Schemas
// -----------------------------------------------------------------------------

export const SessionIdParamSchema = t.Object({
  id: t.String(),
});

export const CreateSessionSchema = t.Object({
  userId: t.String({ minLength: 1 }),
});

export type CreateSessionInput = {
  userId: string;
};

export const SubmitFrameSchema = t.Object({
  frameData: t.String({ minLength: 1 }), // base64 encoded frame
  timestamp: t.String(),
});

export type SubmitFrameInput = {
  frameData: string;
  timestamp: string;
};

// -----------------------------------------------------------------------------
// Response Schemas
// -----------------------------------------------------------------------------

export const CreateSessionResponseSchema = t.Object({
  sessionId: t.String(),
  streamUrl: t.String(),
});

export type CreateSessionResponse = {
  sessionId: string;
  streamUrl: string;
};

export const FrameQueuedResponseSchema = t.Object({
  queued: t.Boolean(),
});

export type FrameQueuedResponse = {
  queued: boolean;
};

export const SessionEndedResponseSchema = t.Object({
  ended: t.Boolean(),
});

export type SessionEndedResponse = {
  ended: boolean;
};
