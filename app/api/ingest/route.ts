import { admin, checked } from "@/lib/supabase";
import { detectMentions, type Brand } from "@/lib/analysis";
import { jsonError } from "@/lib/response";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  if (
    !process.env.N8N_CALLBACK_SECRET ||
    request.headers.get("x-worker-secret") !== process.env.N8N_CALLBACK_SECRET
  )
    return jsonError("Unauthorized", 401);
  try {
    const body = await request.json();
    const { run_id, prompt_id, model_id, repetition } = body;
    if (!run_id || !prompt_id || !model_id || !Number.isInteger(repetition))
      return jsonError("Invalid job identity", 400);
    const db = admin();
    const run = checked(
      await db
        .from("benchmark_runs")
        .select("status,config,repetitions")
        .eq("id", run_id)
        .single(),
    );
    if (run.status === "completed") {
      const existing = checked(
        await db
          .from("responses")
          .select("id")
          .eq("run_id", run_id)
          .eq("prompt_id", prompt_id)
          .eq("model_id", model_id)
          .eq("repetition", repetition)
          .limit(1),
      );
      if (existing.length) return NextResponse.json({ inserted: false });
    }
    if (run.status !== "running") return jsonError("Run is not active", 409);
    const config = run.config as {
      prompts: { id: string }[];
      models: { id: string }[];
      brands: Brand[];
    };
    if (
      !config.prompts.some((p) => p.id === prompt_id) ||
      !config.models.some((m) => m.id === model_id) ||
      repetition < 1 ||
      repetition > run.repetitions
    )
      return jsonError("Job not in run", 400);
    const content =
      typeof body.content === "string" ? body.content.slice(0, 100000) : "";
    const status = body.error || !content ? "error" : "ok";
    const mentions =
      status === "ok" ? detectMentions(content, config.brands) : [];
    const inserted = checked(
      await db.rpc("record_benchmark_response", {
        p_run_id: run_id,
        p_prompt_id: prompt_id,
        p_model_id: model_id,
        p_repetition: repetition,
        p_status: status,
        p_content: status === "ok" ? content : null,
        p_error:
          status === "error"
            ? String(body.error || "Empty model response").slice(0, 2000)
            : null,
        p_latency_ms: Number.isFinite(body.latency_ms)
          ? Math.max(0, Math.round(body.latency_ms))
          : null,
        p_mentions: mentions,
      }),
    );
    return NextResponse.json({ inserted });
  } catch (error) {
    return jsonError(error);
  }
}
