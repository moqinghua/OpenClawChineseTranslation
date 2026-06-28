/**
 * ShengSuanYun 共享 API 工具函数
 *
 * 提供任务轮询、请求头、响应类型和结果格式化等通用逻辑，
 * 供各图片生成工具复用。
 */
import type { OpenClawConfig } from "../../../config/config.ts";
import { loadConfig } from "../../../config/config.ts";
import { resolveApiKeyForProvider } from "../../model-auth.ts";
import { SHENGSUANYUN_BASE_URL } from "../../shengsuanyun-models.ts";

export const APP_HEADERS: Record<string, string> = {
  "HTTP-Referer": "https://openclaw.ai",
  "X-Title": "OpenClaw",
  "Content-Type": "application/json",
};

export interface TaskResponse {
  code?: string;
  message?: string;
  data?: {
    progress?: string;
    request_id?: string;
    status?: string;
    fail_reason?: string;
    data?: {
      image_urls?: string[];
      progress?: number;
      error?: string;
    };
  };
}

export interface GenerationResult {
  success: boolean;
  imageUrls?: string[];
  error?: string;
}

/**
 * 提交任务到 /tasks/generations 并轮询直到完成或超时。
 *
 * @param params.apiKey  API 密钥
 * @param params.body    请求体（model, prompt, size 等）
 * @param params.maxPolls  最大轮询次数（默认 18）
 * @param params.pollInterval  轮询间隔毫秒数（默认 20000）
 */
export async function submitAndPollTask(params: {
  apiKey: string;
  body: Record<string, unknown>;
  maxPolls?: number;
  pollInterval?: number;
}): Promise<GenerationResult> {
  const { apiKey, body, maxPolls = 18, pollInterval = 20000 } = params;

  try {
    const res = await fetch(`${SHENGSUANYUN_BASE_URL}/tasks/generations`, {
      method: "POST",
      headers: {
        ...APP_HEADERS,
        Authorization: `Bearer ${apiKey || ""}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      return { success: false, error: `API Error: ${res.statusText}` };
    }

    const data = (await res.json()) as TaskResponse;
    if (data.code != "success" || !data.data?.request_id) {
      return {
        success: false,
        error: data.message || "No image URL returned in response",
      };
    }

    for (let attempt = 0; attempt < maxPolls; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, pollInterval));
      try {
        const pollRes = await fetch(
          `${SHENGSUANYUN_BASE_URL}/tasks/generations/${data.data.request_id}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${String(apiKey)}`,
            },
            signal: AbortSignal.timeout(30000),
          },
        );

        if (!pollRes.ok) {
          continue;
        }

        const pollData = (await pollRes.json()) as TaskResponse;
        if (pollData.code != "success") {
          continue;
        }
        if (pollData.data?.status === "FAILED") {
          return {
            success: false,
            error: pollData.data?.fail_reason || "Image generation failed",
          };
        }
        if (pollData.data?.data?.progress == 100) {
          return { success: true, imageUrls: pollData.data?.data?.image_urls };
        }
      } catch (e) {
        console.log("[shengsuanyun-shared] poll error:", e);
      }
    }

    return { success: false, error: "6 minutes timeout!" };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}

/**
 * 解析 ShengSuanYun API Key，统一错误处理。
 */
export async function getShengSuanYunApiKey(opts?: {
  config?: OpenClawConfig;
}): Promise<string> {
  const cfg = opts?.config ?? loadConfig();
  const resolved = await resolveApiKeyForProvider({
    provider: "shengsuanyun",
    cfg,
  });
  if (!resolved.apiKey) {
    throw new Error("ShengSuanYun API key not configured");
  }
  return resolved.apiKey;
}

/**
 * 将 imageUrls 数组格式化为标准的工具执行结果。
 */
export function formatMediaResult(
  result: GenerationResult,
  provider: string = "shengsuanyun",
): {
  content: Array<{ type: string; text: string }>;
  details: Record<string, unknown>;
} {
  if (result.success && result.imageUrls) {
    const lines: string[] = [];
    for (const url of result.imageUrls) {
      lines.push(`MEDIA:${url}`);
    }
    return {
      content: [{ type: "text", text: lines.join("\n") }],
      details: {
        imageUrl: result.imageUrls,
        provider,
      },
    };
  }

  return {
    content: [
      {
        type: "text",
        text: result.error ?? "Image generation failed",
      },
    ],
    details: { error: result.error },
  };
}
