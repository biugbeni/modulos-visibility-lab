alter table modulos.benchmark_runs
  add column if not exists source text not null default 'admin';

alter table modulos.benchmark_runs
  add column if not exists callback_token_hash text;

drop function if exists modulos.create_benchmark_run(integer, integer, jsonb, boolean);

create or replace function modulos.create_benchmark_run(
  p_total integer,
  p_repetitions integer,
  p_config jsonb,
  p_callback_token_hash text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run_id uuid;
begin
  if p_total is null or p_total < 1 or p_repetitions is null or p_repetitions < 1 then
    raise exception 'Invalid benchmark size';
  end if;
  if p_callback_token_hash is null or p_callback_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid callback token hash';
  end if;

  insert into modulos.benchmark_runs
    (status, total, repetitions, config, source, callback_token_hash)
  values
    ('running', p_total, p_repetitions, p_config, 'public', p_callback_token_hash)
  returning id into v_run_id;

  return v_run_id;
end;
$$;

revoke all on function modulos.create_benchmark_run(integer, integer, jsonb, text)
  from public, anon, authenticated;
grant execute on function modulos.create_benchmark_run(integer, integer, jsonb, text)
  to service_role;
