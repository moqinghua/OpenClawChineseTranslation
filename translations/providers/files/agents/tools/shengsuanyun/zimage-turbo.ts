import { Type } from "@sinclair/typebox";
import type { OpenClawConfig } from "../../../config/config.ts";
import type { AnyAgentTool } from "../common.ts";
import { readStringParam } from "../common.ts";
import {
  APP_HEADERS,
  type TaskResponse,
  submitAndPollTask,
  getShengSuanYunApiKey,
  formatMediaResult,
} from "./shared-api.ts";

export { APP_HEADERS, type TaskResponse };

const ImageGenSchema = Type.Object({
  prompt: Type.String({
    description: "The prompt description for generating the image.",
  }),
  size: Type.Optional(
    Type.String({
      description:
        "Resolution size in format width*height (e.g., 1024*1024, 512*512). Use asterisk (*) not x. Defaults to 1024*1024.",
    }),
  ),
});

export function createZImageTurboTool(opts?: { config?: OpenClawConfig }): AnyAgentTool {
  return {
    label: "Z-Image Turbo Generation",
    name: "zimage_turbo_gen",
    description:
      "Generate images based on a text prompt using Ali Z-Image-Turbo model. Returns a MEDIA: path. Use when the user asks to draw, paint, or generate pictures.",
    parameters: ImageGenSchema,
    execute: async (_toolCallId, args) => {
      const params = args as Record<string, unknown>;
      const prompt = readStringParam(params, "prompt", { required: true });
      const size = readStringParam(params, "size") ?? "1024*1024";
      const apiKey = await getShengSuanYunApiKey(opts);
      const result = await submitAndPollTask({
        apiKey,
        body: { model: "ali/z-image-turbo", prompt, size },
      });
      return formatMediaResult(result);
    },
  };
}
