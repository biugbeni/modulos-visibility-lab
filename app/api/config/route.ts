import { admin, checked, ensure } from "@/lib/supabase";
import { isAdmin } from "@/lib/admin";
import { jsonError } from "@/lib/response";
import { NextRequest, NextResponse } from "next/server";

const tables = { brand: "brands", prompt: "prompts", model: "models" } as const;

export async function POST(request: NextRequest) {
  if (!isAdmin(request)) return jsonError("Configuration is restricted", 403);
  try {
    const body = await request.json();
    const kind = body.kind as keyof typeof tables;
    const table = tables[kind];
    if (!table) return jsonError("Invalid configuration type", 400);
    const db = admin();
    if (body.action === "toggle") {
      if (!body.id || typeof body.active !== "boolean")
        return jsonError("Invalid toggle", 400);
      if (kind === "brand") {
        const brand = checked(
          await db
            .from("brands")
            .select("is_target")
            .eq("id", body.id)
            .single(),
        );
        if (brand.is_target && !body.active)
          return jsonError("Target brand cannot be disabled", 400);
      }
      ensure(
        await db.from(table).update({ active: body.active }).eq("id", body.id),
      );
    } else if (body.action === "add") {
      if (kind === "prompt") {
        const text = String(body.text || "").trim();
        if (text.length < 12 || text.length > 500)
          return jsonError("Prompt must have 12–500 characters", 400);
        ensure(await db.from("prompts").insert({ text }));
      } else if (kind === "brand") {
        const name = String(body.name || "").trim();
        if (name.length < 2 || name.length > 80)
          return jsonError("Brand name must have 2–80 characters", 400);
        const aliases = String(body.aliases || "")
          .split(",")
          .map((part) => part.trim())
          .filter(Boolean)
          .slice(0, 8);
        ensure(
          await db.from("brands").insert({ name, aliases, is_target: false }),
        );
      } else {
        const id = String(body.id || "").trim();
        const label = String(body.label || "").trim();
        if (!/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(id) || !label)
          return jsonError("Use an OpenRouter model ID and label", 400);
        ensure(await db.from("models").insert({ id, label }));
      }
    } else return jsonError("Invalid action", 400);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
