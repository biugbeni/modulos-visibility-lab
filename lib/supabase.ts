import { createClient } from "@supabase/supabase-js";

export function admin() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key)
    throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are required");
  return createClient(url, key, {
    db: { schema: "modulos" },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function checked<T>(result: {
  data: T;
  error: { message: string } | null;
}): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null) throw new Error("Supabase returned no data");
  return result.data as NonNullable<T>;
}

export function ensure(result: { error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
}
