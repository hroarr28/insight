import { NextRequest, NextResponse } from "next/server";
import { liveConfigurationError, liveProvider, resolveAppMode } from "@/lib/app-mode";
import { safeLog } from "@/lib/config-status";
import { jsonError } from "@/lib/http";
import { EmbeddingDimensionError } from "@/lib/providers/config";
import { normalizeQuestion, playbackFor } from "@/lib/replay";
import { currentReplay } from "@/lib/replay-data";
import { resolveRetrievalMode } from "@/lib/retrieval";
import {
  guardBodySize,
  guardSearchRate,
  guardStorageConfig,
  MAX_JSON_BYTES,
  validateSearchInput,
} from "@/lib/request-guards";
import { retrieveForApp } from "@/lib/search-documents";
import { enforceDemoSpend } from "@/lib/spend-cap";
import { consumeDemoCall } from "@/lib/spend-store";
import type { RetrievalMode } from "@/lib/types";

export async function POST(request: NextRequest) {
  try {
    const oversized = guardBodySize(request, MAX_JSON_BYTES);
    if (oversized) return oversized;
    const limited = guardSearchRate(request);
    if (limited) return limited;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("Request body must be JSON.", 400);
    }
    const parsed = validateSearchInput(body);
    if (!parsed.ok) return jsonError(parsed.error, 400);

    if (resolveAppMode() === "demo") {
      const replay = currentReplay();
      const playback = playbackFor(replay, parsed.query);
      const wanted = normalizeQuestion(parsed.query);
      const known = replay.questions.some((item) => normalizeQuestion(item.question) === wanted);
      return NextResponse.json({
        results: playback.recorded && known ? playback.sources : [],
        demo: true,
      });
    }

    const liveError = liveConfigurationError();
    if (liveError) return jsonError(liveError, 503);
    const storage = guardStorageConfig();
    if (storage) return storage;
    if (liveProvider() === "openai") {
      const spend = await enforceDemoSpend(process.env, consumeDemoCall);
      if (!spend.ok) {
        return jsonError(spend.error ?? "Request refused.", spend.status ?? 503);
      }
    }

    let mode: RetrievalMode = resolveRetrievalMode(process.env.RETRIEVAL_MODE);
    if (body && typeof body === "object" && !Array.isArray(body) && "mode" in body) {
      const requested = (body as { mode?: unknown }).mode;
      if (requested !== "vector" && requested !== "hybrid" && requested !== "hybrid-rerank") {
        return jsonError("Mode must be vector, hybrid, or hybrid-rerank.", 400);
      }
      mode = requested;
    }

    const { results } = await retrieveForApp(parsed.query, parsed.limit, mode);
    return NextResponse.json({ results });
  } catch (error) {
    if (error instanceof EmbeddingDimensionError) return jsonError(error.message, 400);
    safeLog("Search", error);
    return jsonError("Internal server error.", 500);
  }
}
