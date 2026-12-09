import { admin, checked } from "@/lib/supabase";
import { isAdmin } from "@/lib/admin";
import { jsonError } from "@/lib/response";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const repetitions = Number(body.repetitions ?? 3);
    if (!Number.isInteger(repetitions) || repetitions < 1 || repetitions > 5)
      return jsonError("Repetitions must be between 1 and 5", 400);
    const publicRun = !isAdmin(request);
    if (publicRun && repetitions > 3)
      return jsonError("Public runs allow up to 3 repetitions", 400);
    const webhook = process.env.N8N_WEBHOOK_URL;
    const secret = process.env.N8N_TRIGGER_SECRET;
    const baseUrl = process.env.APP_BASE_URL;
    if (!webhook || !secret || !baseUrl)
      return jsonError(
        "N8N_WEBHOOK_URL, N8N_TRIGGER_SECRET and APP_BASE_URL are required",
        503,
      );
    const db = admin();
    const [promptsResult, modelsResult, brandsResult] = await Promise.all([
      db.from("prompts").select("id,text").eq("active", true),
      db.from("models").select("id,label").eq("active", true),
      db
        .from("brands")
        .select("id,name,aliases,is_target,active")
        .eq("active", true),
    ]);
    const prompts = checked(promptsResult);
    const models = checked(modelsResult);
    const brands = checked(brandsResult);
    if (!prompts.length || !models.length || !brands.some((b) => b.is_target))
      return jsonError(
        "Activate at least one prompt, model, and target brand",
        400,
      );
    const catalogResponse = await fetch("https://openrouter.ai/api/v1/models", {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!catalogResponse.ok)
      return jsonError("Could not verify OpenRouter model availability", 503);
    const catalog = (await catalogResponse.json()) as {
      data?: { id: string }[];
    };
    if (!Array.isArray(catalog.data))
      return jsonError("Invalid OpenRouter model catalog", 503);
    const available = new Set(catalog.data.map((model) => model.id));
    const unavailable = models.filter((model) => !available.has(model.id));
    if (unavailable.length)
      return jsonError(
        `Unavailable OpenRouter model: ${unavailable.map((model) => model.id).join(", ")}`,
        400,
      );
    const jobs = prompts.flatMap((prompt) =>
      models.flatMap((model) =>
        Array.from({ length: repetitions }, (_, i) => ({
          prompt_id: prompt.id,
          prompt_text: prompt.text,
          model_id: model.id,
          repetition: i + 1,
        })),
      ),
    );
    if (jobs.length > 150)
      return jsonError("Maximum 150 requests per run", 400);
    if (publicRun && jobs.length > 90)
      return jsonError("Public runs allow up to 90 model requests", 400);
    const runResult = await db.rpc("create_benchmark_run", {
      p_total: jobs.length,
      p_repetitions: repetitions,
      p_config: { brands, prompts, models },
      p_public: publicRun,
    });
    if (runResult.error) {
      const limited = /already running|limit reached/i.test(
        runResult.error.message,
      );
      return jsonError(runResult.error.message, limited ? 429 : 500);
    }
    const runId = checked(runResult);
    let response: Response;
    try {
      response = await fetch(webhook, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-start-secret": secret,
        },
        body: JSON.stringify({
          run_id: runId,
          jobs,
          callback_url: `${baseUrl.replace(/\/$/, "")}/api/ingest`,
        }),
        signal: AbortSignal.timeout(12000),
      });
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      await db
        .from("benchmark_runs")
        .update({
          status: "failed",
          error: `n8n webhook unavailable: ${reason}`,
          finished_at: new Date().toISOString(),
        })
        .eq("id", runId);
      return jsonError(`n8n webhook unavailable: ${reason}`, 502);
    }
    if (!response.ok) {
      await db
        .from("benchmark_runs")
        .update({
          status: "failed",
          error: `n8n webhook returned HTTP ${response.status}`,
          finished_at: new Date().toISOString(),
        })
        .eq("id", runId);
      return jsonError(`n8n webhook returned HTTP ${response.status}`, 502);
    }
    return NextResponse.json(
      { id: runId, total: jobs.length },
      { status: 202 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
