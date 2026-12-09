import { admin, checked, ensure } from "@/lib/supabase";
import { summarize, type Brand } from "@/lib/analysis";
import { jsonError } from "@/lib/response";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const db = admin();
    ensure(
      await db
        .from("benchmark_runs")
        .update({
          status: "failed",
          error: "No callback received for over 60 minutes",
          finished_at: new Date().toISOString(),
        })
        .eq("status", "running")
        .lt("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString()),
    );
    const [brandsResult, promptsResult, modelsResult, runsResult] =
      await Promise.all([
        db.from("brands").select("*").order("name"),
        db.from("prompts").select("*").order("created_at"),
        db.from("models").select("*").order("id"),
        db
          .from("benchmark_runs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(20),
      ]);
    const brands = checked(brandsResult) as Brand[];
    const prompts = checked(promptsResult);
    const models = checked(modelsResult);
    const runs = checked(runsResult);
    const trendRuns = runs
      .filter((run) => run.status === "completed")
      .slice(0, 6);
    const trends = await Promise.all(
      trendRuns.map(async (run) => {
        const runResponses = checked(
          await db
            .from("responses")
            .select("id,model_id,status")
            .eq("run_id", run.id)
            .limit(150),
        );
        const responseIds = runResponses.map((response) => response.id);
        const runMentions = responseIds.length
          ? checked(
              await db
                .from("mentions")
                .select("response_id,brand_id,position")
                .in("response_id", responseIds),
            )
          : [];
        const runBrands = (run.config as { brands: Brand[] }).brands;
        const result = summarize(runBrands, runResponses, runMentions);
        return {
          id: run.id,
          created_at: run.created_at,
          visibility:
            result.brands.find((brand) => brand.is_target)?.visibility ?? 0,
          valid: result.valid,
        };
      }),
    );
    const selectedRun = request.nextUrl.searchParams.get("run");
    const latest = selectedRun
      ? runs.find((run) => run.id === selectedRun)
      : runs[0];
    if (selectedRun && !latest) return jsonError("Run not found", 404);
    let summary = null;
    let responses: unknown[] = [];
    if (latest) {
      const responseResult = await db
        .from("responses")
        .select(
          "id,run_id,prompt_id,model_id,repetition,status,content,error,latency_ms,created_at",
        )
        .eq("run_id", latest.id)
        .order("created_at", { ascending: false })
        .limit(1000);
      responses = checked(responseResult);
      const ids = (responses as { id: string }[]).map((r) => r.id);
      const mentions = ids.length
        ? checked(
            await db
              .from("mentions")
              .select("response_id,brand_id,position,first_offset")
              .in("response_id", ids),
          )
        : [];
      summary = summarize(
        (latest.config as { brands: Brand[] }).brands,
        responses as { id: string; model_id: string; status: string }[],
        mentions,
      );
    }
    return NextResponse.json({
      brands,
      prompts,
      models,
      runs,
      responses,
      summary,
      trends: trends.reverse(),
    });
  } catch (error) {
    return jsonError(error);
  }
}
