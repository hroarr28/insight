import { NextRequest } from "next/server";
import { streamText } from "ai";
import { liveConfigurationError, liveProvider, resolveAppMode } from "@/lib/app-mode";
import { safeLog } from "@/lib/config-status";
import { buildSystemPrompt } from "@/lib/grounding";
import { jsonError } from "@/lib/http";
import { chatLanguageModel } from "@/lib/providers";
import { EmbeddingDimensionError } from "@/lib/providers/config";
import { playbackFor } from "@/lib/replay";
import { currentReplay, demoBanner } from "@/lib/replay-data";
import { resolveRetrievalMode } from "@/lib/retrieval";
import {
  guardAskRate,
  guardBodySize,
  guardStorageConfig,
  MAX_JSON_BYTES,
  validateQuestionInput,
} from "@/lib/request-guards";
import { retrieveForApp } from "@/lib/search-documents";
import { enforceDemoSpend } from "@/lib/spend-cap";
import { consumeDemoCall } from "@/lib/spend-store";
import { textStream } from "@/lib/text-stream";

export const maxDuration = 30;

function replayResponse(question: string): Response {
  const replay = currentReplay();
  const playback = playbackFor(replay, question);
  const headers = new Headers({
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "no-store",
    "x-demo-mode": "replay",
    "x-demo-recorded": playback.recorded ? "true" : "false",
    "x-demo-label": demoBanner(replay),
  });
  if (playback.sources.length > 0) {
    headers.set("x-sources", Buffer.from(JSON.stringify(playback.sources)).toString("base64"));
  }
  return new Response(textStream(playback.text), { status: 200, headers });
}

export async function POST(request: NextRequest) {
  try {
    const oversized = guardBodySize(request, MAX_JSON_BYTES);
    if (oversized) return oversized;
    const limited = guardAskRate(request);
    if (limited) return limited;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("Request body must be JSON.", 400);
    }
    const parsed = validateQuestionInput(body);
    if (!parsed.ok) return jsonError(parsed.error, 400);

    if (resolveAppMode() === "demo") return replayResponse(parsed.question);

    const liveError = liveConfigurationError();
    if (liveError) return jsonError(liveError, 503);
    const storage = guardStorageConfig();
    if (storage) return storage;

    if (liveProvider() === "openai") {
      const spend = await enforceDemoSpend(process.env, consumeDemoCall);
      if (!spend.ok) {
        return jsonError(spend.error ?? "Request refused.", spend.status ?? 503, {
          ...(spend.retryAfterSeconds ? { "retry-after": String(spend.retryAfterSeconds) } : {}),
        });
      }
    }

    const { results, context } = await retrieveForApp(
      parsed.question,
      6,
      resolveRetrievalMode(process.env.RETRIEVAL_MODE)
    );
    const sourcesHeader = Buffer.from(JSON.stringify(results)).toString("base64");

    const result = streamText({
      model: chatLanguageModel(),
      system: buildSystemPrompt(context),
      messages: [...parsed.history, { role: "user" as const, content: parsed.question }],
    });
    const response = result.toTextStreamResponse();
    response.headers.set("cache-control", "no-store");
    response.headers.set("x-sources", sourcesHeader);
    return response;
  } catch (error) {
    if (error instanceof EmbeddingDimensionError) return jsonError(error.message, 400);
    safeLog("Ask", error);
    return jsonError("Internal server error.", 500);
  }
}
