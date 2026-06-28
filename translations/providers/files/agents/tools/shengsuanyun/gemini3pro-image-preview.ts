import { Type } from "@sinclair/typebox";
import type { OpenClawConfig } from "../../../config/config.ts";
import type { AnyAgentTool } from "../common.ts";
import { readStringArrayParam, readStringParam } from "../common.ts";
import {
  submitAndPollTask,
  getShengSuanYunApiKey,
  formatMediaResult,
} from "./shared-api.ts";

const ImageGenSchema = Type.Object({
  prompt: Type.String({
    description: "The prompt description for generating the image.",
  }),
  aspect_ratio: Type.Optional(
    Type.String({
      description: "Aspect ratio of the image. Defaults to 1:1.",
      enum: ["1:1", "3:2", "2:3", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"],
    }),
  ),
  images: Type.Optional(
    Type.Array(Type.String(), {
      description: "Material or pictureUrl array that needs to be edited",
    }),
  ),
  size: Type.Optional(
    Type.String({
      description: "Resolution size. Defaults to 1K.",
      enum: ["1K", "2K", "4K"],
    }),
  ),
});

export function createGemini3ProImageTool(opts?: { config?: OpenClawConfig }): AnyAgentTool {
  return {
    label: "Gemini 3 Pro Image Generation",
    name: "gemini3pro_image_gen",
    description:
      "Generate images based on a text prompt using Google Gemini 3 Pro Image Preview model. Returns a MEDIA: path. Use when the user asks to draw, paint, or generate pictures.",
    parameters: ImageGenSchema,
    execute: async (_toolCallId, args) => {
      const params = args as Record<string, unknown>;
      const prompt = readStringParam(params, "prompt", { required: true });
      const aspectRatio = readStringParam(params, "aspect_ratio") ?? "1:1";
      const size = readStringParam(params, "size") ?? "1K";
      const images = readStringArrayParam(params, "images") ?? undefined;
      const apiKey = await getShengSuanYunApiKey(opts);
      const result = await submitAndPollTask({
        apiKey,
        body: {
          model: "ali/gemini-3-pro-image-preview",
          prompt,
          images,
          aspect_ratio: aspectRatio,
          size,
        },
      });
      return formatMediaResult(result);
    },
  };
}
