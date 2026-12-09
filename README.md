# Modulos Visibility Lab

A Vercel-ready AI brand visibility tracker. The web app starts a run, **n8n performs every OpenRouter request**, and Supabase stores responses and brand mentions. Failed model requests are recorded separately and excluded from visibility denominators.

## Architecture

```text
Browser → Vercel /api/runs → n8n webhook → OpenRouter
   ↑                                    ↓
   └── Vercel /api/dashboard ← Supabase ← Vercel /api/ingest
```

The Vercel endpoint returns immediately after n8n accepts the job. n8n sends one callback per answer. A Supabase function inserts the answer, mentions, and progress in one transaction. Duplicate callbacks do not duplicate results. The UI polls while a run is active.

## 1. Supabase

1. Create a Supabase project.
2. Run [001_initial.sql](supabase/migrations/001_initial.sql), then [002_public_demo.sql](supabase/migrations/002_public_demo.sql) in the SQL Editor.
3. In **Project Settings → API → Exposed schemas**, add `modulos`. The Supabase Data API needs this for the server-side client to reach the custom schema.
4. Copy the project URL and **secret key** (or legacy service role key) into the Vercel environment variables below. Keep this key on the server. The migration enables RLS and grants table access only to the service role.

The first migration seeds Modulos, four tracked comparison brands, ten neutral buyer prompts, and three OpenRouter model IDs verified on 9 December 2026. The second migration allows one run at a time and at most three public runs per rolling 24 hours. A public run can make at most 90 model requests. The app rechecks model availability before each run. Check pricing in OpenRouter before sharing the demo.

## 2. n8n

1. Import [modulos-benchmark.workflow.json](n8n/modulos-benchmark.workflow.json).
2. Set two **Header Auth** credentials and one **OpenRouter** credential:

   | Node                  | Header name               | Value                           |
   | --------------------- | ------------------------- | ------------------------------- |
   | Start benchmark       | `x-start-secret`          | the `N8N_TRIGGER_SECRET` value  |
   | OpenRouter Chat Model | n8n OpenRouter credential | Your OpenRouter API key         |
   | Store response        | `x-worker-secret`         | the `N8N_CALLBACK_SECRET` value |

3. Activate the workflow. Copy its **production** webhook URL into `N8N_WEBHOOK_URL`. It should end in `/webhook/modulos-benchmark`.
4. Test with one active prompt, one active model, and one repeat before running the full 90-call benchmark. The workflow must be reachable from Vercel, and n8n must be able to reach your deployed app's `/api/ingest` endpoint.

The workflow uses n8n's [OpenRouter Chat Model](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.lmchatopenrouter/) with a Basic LLM Chain. Each job runs in a one-item loop so the model expression resolves to the correct model; n8n sub-nodes otherwise resolve expressions against the first input item. OpenRouter's API key stays in n8n's native credential. The callback to the Vercel app still uses an HTTP Request node.

## 3. Vercel

Import this folder as a Next.js project. Set these environment variables for Production and Preview as needed:

| Variable              | Purpose                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`        | Supabase project URL                                                                                                          |
| `SUPABASE_SECRET_KEY` | Supabase secret or service role key; server only                                                                              |
| `N8N_WEBHOOK_URL`     | Active production webhook URL                                                                                                 |
| `N8N_TRIGGER_SECRET`  | Same value as n8n Start benchmark Header Auth credential                                                                      |
| `N8N_CALLBACK_SECRET` | Same value as n8n Store response Header Auth credential                                                                       |
| `ADMIN_API_TOKEN`     | Optional server-only token for configuration changes and unrestricted admin runs; if unset, configuration writes are disabled |
| `APP_BASE_URL`        | Exact deployed origin, e.g. `https://visibility.example.com`                                                                  |

Deploy, then set `APP_BASE_URL` to that deployment's permanent URL and redeploy if it was unknown at first. The demo needs no visitor login. Anyone with the URL can view benchmark results and raw answers and can start a rate-limited run. Visitors cannot change prompts, brands, or models. Keep all keys and tokens server-side; none uses a `NEXT_PUBLIC_` prefix.

## Local development

Requires Node.js 20.9+ and pnpm. Copy `.env.example` to `.env.local`, fill in real values, and run:

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`. A remote n8n instance cannot call your localhost callback URL; use a public tunnel for end-to-end local testing or test against Vercel.

## Metrics

| Metric             | Definition                                                                        |
| ------------------ | --------------------------------------------------------------------------------- |
| Brand visibility   | Valid responses containing a tracked brand ÷ all valid responses                  |
| Share of voice     | Responses mentioning the brand ÷ all tracked brand mentions                       |
| First mention rate | Valid responses where this brand is the first tracked brand ÷ all valid responses |
| Average position   | Average order among tracked brands when mentioned                                 |
| Model visibility   | Brand visibility within each model's valid responses                              |
| Visibility trend   | Target-brand visibility across the six most recent completed runs                 |

Matching is case-insensitive, uses whole names or configured aliases, and counts each brand at most once per response. Position is based on text order among **tracked brands**, not a model's structured ranking. Raw answers are retained for review. Compare trend points with the same prompts, models, and brand set; changing the configuration changes what is measured. These benchmarks measure responses from OpenRouter API models under this workflow's settings; they do not represent the consumer ChatGPT, Claude, or Gemini apps.

## Verification

```bash
pnpm test
pnpm build
```

The current repository has no Supabase project, n8n instance, OpenRouter key, or Vercel account connected, so the external round trip must be run after those values are configured.
