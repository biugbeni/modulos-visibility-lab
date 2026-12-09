alter table modulos.benchmark_runs
  add column if not exists source text not null default 'admin';

create index if not exists benchmark_runs_public_window
  on modulos.benchmark_runs (created_at)
  where source = 'public';

create or replace function modulos.create_benchmark_run(
  p_total integer,
  p_repetitions integer,
  p_config jsonb,
  p_public boolean
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(41572009);

  update modulos.benchmark_runs
  set status = 'failed',
      error = 'No callback received for over 60 minutes',
      finished_at = now()
  where status = 'running'
    and created_at < now() - interval '60 minutes';

  if exists (select 1 from modulos.benchmark_runs where status = 'running') then
    raise exception 'A benchmark is already running';
  end if;

  if p_total < 1 or p_total > 150 or p_repetitions < 1 or p_repetitions > 5 then
    raise exception 'Invalid benchmark size';
  end if;

  if p_public then
    if p_total > 90 or p_repetitions > 3 then
      raise exception 'Public benchmark size limit reached';
    end if;
    if (select count(*) from modulos.benchmark_runs
        where source = 'public'
          and created_at >= now() - interval '24 hours') >= 3 then
      raise exception 'Public benchmark daily limit reached';
    end if;
  end if;

  insert into modulos.benchmark_runs (status, total, repetitions, config, source)
  values ('running', p_total, p_repetitions, p_config,
          case when p_public then 'public' else 'admin' end)
  returning id into v_run_id;

  return v_run_id;
end;
$$;

revoke all on function modulos.create_benchmark_run(integer, integer, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function modulos.create_benchmark_run(integer, integer, jsonb, boolean)
  to service_role;
