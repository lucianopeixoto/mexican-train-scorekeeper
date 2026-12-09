import { visionPromptForLocale } from "./prompts.js";
import { scanResultSchema, type ScanResult } from "./validation.js";

// Vision counting through an OpenAI-compatible chat-completions endpoint.
// Configuration comes only from environment variables; the API key is
// never sent to the client. When no key is configured the caller gets a
// typed "not configured" result and the UI falls back to manual entry.

export interface VisionConfig {
  apiKey: string | undefined;
  baseUrl: string;
  model: string;
}

export function visionConfig(): VisionConfig {
  return {
    apiKey: process.env.OPENAI_API_KEY,
    baseUrl: process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
    model: process.env.OPENAI_VISION_MODEL ?? "gpt-4o-mini",
  };
}

export class VisionNotConfiguredError extends Error {
  constructor() {
    super("Vision counting is not configured on this server");
    this.name = "VisionNotConfiguredError";
  }
}

export class VisionServiceError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "VisionServiceError";
    this.status = status;
  }
}

export async function countTilesFromPhoto(
  imageBuffer: Buffer,
  mimeType: string,
  locale: string | undefined,
  config: VisionConfig = visionConfig(),
): Promise<ScanResult> {
  if (!config.apiKey) {
    throw new VisionNotConfiguredError();
  }
  const base64 = imageBuffer.toString("base64");
  const endpoint = `${config.baseUrl.replace(/\/$/, "")}/chat/completions`;
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: visionPromptForLocale(locale) },
              {
                type: "image_url",
                image_url: { url: `data:${mimeType};base64,${base64}` },
              },
            ],
          },
        ],
        max_tokens: 1000,
        response_format: { type: "json_object" },
        temperature: 0,
      }),
    });
  } catch (cause) {
    throw new VisionServiceError(
      `Could not reach the vision service: ${cause instanceof Error ? cause.message : String(cause)}`,
    );
  }
  if (!res.ok) {
    throw new VisionServiceError(
      `Vision service returned HTTP ${res.status}`,
      502,
    );
  }
  const payload = (await res.json()) as {
    choices?: { message?: { content?: string | null } }[];
  };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    throw new VisionServiceError("Vision service returned an empty answer");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new VisionServiceError("Vision service answer was not valid JSON");
  }
  const validated = scanResultSchema.safeParse(parsed);
  if (!validated.success) {
    throw new VisionServiceError("Vision service answer failed validation");
  }
  const computed = validated.data.tiles.reduce(
    (sum, [a, b]) => sum + a + b,
    0,
  );
  if (computed !== validated.data.total) {
    throw new VisionServiceError(
      "Vision service total does not match its tile list",
    );
  }
  return validated.data;
}
