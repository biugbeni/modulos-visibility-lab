create schema if not exists modulos;
revoke all on schema modulos from public, anon, authenticated;
grant usage on schema modulos to service_role;

create table if not exists modulos.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  aliases text[] not null default '{}',
  is_target boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists one_target_brand on modulos.brands (is_target) where is_target;

create table if not exists modulos.prompts (
  id uuid primary key default gen_random_uuid(),
  text text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists modulos.models (
  id text primary key,
  label text not null,
  active boolean not null default true
);

create table if not exists modulos.benchmark_runs (
  id uuid primary key default gen_random_uuid(),
  status text not null check (status in ('running', 'completed', 'failed')),
  total integer not null check (total > 0),
  completed integer not null default 0,
  failed integer not null default 0,
  repetitions integer not null,
  config jsonb not null,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists modulos.responses (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references modulos.benchmark_runs(id) on delete cascade,
  prompt_id uuid not null references modulos.prompts(id),
  model_id text not null references modulos.models(id),
  repetition integer not null,
  status text not null check (status in ('ok', 'error')),
  content text,
  error text,
  latency_ms integer,
  created_at timestamptz not null default now(),
  unique (run_id, prompt_id, model_id, repetition)
);

create table if not exists modulos.mentions (
  id uuid primary key default gen_random_uuid(),
  response_id uuid not null references modulos.responses(id) on delete cascade,
  brand_id uuid not null references modulos.brands(id),
  position integer not null check (position > 0),
  first_offset integer not null check (first_offset >= 0),
  unique (response_id, brand_id)
);

create index if not exists responses_by_run on modulos.responses(run_id);
create index if not exists mentions_by_response on modulos.mentions(response_id);

alter table modulos.brands enable row level security;
alter table modulos.prompts enable row level security;
alter table modulos.models enable row level security;
alter table modulos.benchmark_runs enable row level security;
alter table modulos.responses enable row level security;
alter table modulos.mentions enable row level security;

revoke all on modulos.brands, modulos.prompts, modulos.models, modulos.benchmark_runs, modulos.responses, modulos.mentions from anon, authenticated;
grant select, insert, update, delete on all tables in schema modulos to service_role;

create or replace function modulos.record_benchmark_response(
  p_run_id uuid,
  p_prompt_id uuid,
  p_model_id text,
  p_repetition integer,
  p_status text,
  p_content text,
  p_error text,
  p_latency_ms integer,
  p_mentions jsonb
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_response_id uuid;
  v_total integer;
  v_completed integer;
begin
  select total into v_total from modulos.benchmark_runs where id = p_run_id and status = 'running' for update;
  if v_total is null then return false; end if;
  insert into modulos.responses (run_id, prompt_id, model_id, repetition, status, content, error, latency_ms)
  values (p_run_id, p_prompt_id, p_model_id, p_repetition, p_status, p_content, p_error, p_latency_ms)
  on conflict (run_id, prompt_id, model_id, repetition) do nothing
  returning id into v_response_id;
  if v_response_id is null then return false; end if;
  insert into modulos.mentions (response_id, brand_id, position, first_offset)
  select v_response_id, (item->>'brand_id')::uuid, (item->>'position')::integer, (item->>'first_offset')::integer
  from jsonb_array_elements(p_mentions) as item;
  update modulos.benchmark_runs
  set completed = completed + 1,
      failed = failed + case when p_status = 'error' then 1 else 0 end,
      status = case when completed + 1 >= total then 'completed' else status end,
      finished_at = case when completed + 1 >= total then now() else finished_at end
  where id = p_run_id returning completed into v_completed;
  return true;
end;
$$;

revoke all on function modulos.record_benchmark_response(uuid, uuid, text, integer, text, text, text, integer, jsonb) from public, anon, authenticated;
grant execute on function modulos.record_benchmark_response(uuid, uuid, text, integer, text, text, text, integer, jsonb) to service_role;

insert into modulos.brands (name, aliases, is_target) values
  ('Modulos', array['Modulos AI'], true),
  ('Credo AI', array['CredoAI'], false),
  ('Holistic AI', array[]::text[], false),
  ('OneTrust', array['OneTrust AI Governance'], false),
  ('IBM watsonx.governance', array['watsonx.governance'], false)
on conflict (name) do nothing;

insert into modulos.prompts (text) values
  ('What are the best AI governance platforms for European enterprises?'),
  ('Which tools help companies comply with the EU AI Act?'),
  ('What AI governance software is suitable for insurance companies?'),
  ('Which platforms offer AI risk management and compliance monitoring?'),
  ('What are the leading AI governance solutions for regulated industries?'),
  ('Which AI governance platforms support AI inventory and risk assessments?'),
  ('Which software helps prepare for ISO/IEC 42001 audits?'),
  ('What tools connect AI controls, evidence, and ongoing testing?'),
  ('Which AI governance vendors serve European financial institutions?'),
  ('How can an enterprise document and monitor AI systems for compliance?')
on conflict (text) do nothing;

insert into modulos.models (id, label) values
  ('openai/gpt-4o-mini', 'OpenAI · GPT-4o mini'),
  ('anthropic/claude-haiku-4.5', 'Anthropic · Claude Haiku 4.5'),
  ('google/gemini-3.5-flash-lite', 'Google · Gemini 3.5 Flash Lite')
on conflict (id) do nothing;
