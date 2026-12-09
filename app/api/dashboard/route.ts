import { admin, checked } from "@/lib/supabase";
import { summarize, type Brand } from "@/lib/analysis";
import { jsonError } from "@/lib/response";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

async function allResponses(
  db: ReturnType<typeof admin>,
  runId: string,
  columns: string,
) {
  const rows: unknown[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const page = checked(
      await db
        .from("responses")
        .select(columns)
        .eq("run_id", runId)
        .order("id")
        .range(offset, offset + pageSize - 1),
    );
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}

async function allMentions(
  db: ReturnType<typeof admin>,
  responseIds: string[],
) {
  const mentions: unknown[] = [];
  const pageSize = 500;
  for (let start = 0; start < responseIds.length; start += 100) {
    const ids = responseIds.slice(start, start + 100);
    for (let offset = 0; ; offset += pageSize) {
      const page = checked(
        await db
          .from("mentions")
          .select("response_id,brand_id,position,first_offset")
          .in("response_id", ids)
          .order("id")
          .range(offset, offset + pageSize - 1),
      );
      mentions.push(...page);
      if (page.length < pageSize) break;
    }
  }
  return mentions;
}

export async function GET(request: NextRequest) {
  try {
    const db = admin();
    const [brandsResult, promptsResult, modelsResult, runsResult] =
      await Promise.all([
        db.from("brands").select("*").order("name"),
        db.from("prompts").select("*").order("created_at"),
        db.from("models").select("*").order("id"),
        db
          .from("benchmark_runs")
          .select(
            "id,status,total,completed,failed,repetitions,config,error,created_at,finished_at,source",
          )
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
        const runResponses = (await allResponses(
          db,
          run.id,
          "id,model_id,status",
        )) as { id: string; model_id: string; status: string }[];
        const responseIds = runResponses.map((response) => response.id);
        const runMentions = (await allMentions(db, responseIds)) as {
          response_id: string;
          brand_id: string;
          position: number;
        }[];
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
      responses = await allResponses(
        db,
        latest.id,
        "id,run_id,prompt_id,model_id,repetition,status,content,error,latency_ms,created_at",
      );
      const ids = (responses as { id: string }[]).map((r) => r.id);
      const mentions = (await allMentions(db, ids)) as {
        response_id: string;
        brand_id: string;
        position: number;
      }[];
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
