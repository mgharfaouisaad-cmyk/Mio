-- GENESIS EnterOS safe MOCK runtime.
-- LIVE execution is intentionally disabled. Only tasks explicitly tagged
-- payload.runtime_mode = 'mock' can be dispatched by the scheduled worker.

create schema if not exists private;

create table if not exists private.enteros_runtime_controls (
  id boolean primary key default true check (id = true),
  execution_mode text not null default 'mock' check (execution_mode in ('off','mock','live')),
  live_enabled boolean not null default false,
  max_cost_per_task_usd numeric(12,4) not null default 0 check (max_cost_per_task_usd >= 0),
  daily_budget_usd numeric(12,4) not null default 0 check (daily_budget_usd >= 0),
  monthly_budget_usd numeric(12,4) not null default 0 check (monthly_budget_usd >= 0),
  updated_at timestamptz not null default now(),
  updated_by text not null default 'system'
);

insert into private.enteros_runtime_controls
  (id, execution_mode, live_enabled, max_cost_per_task_usd, daily_budget_usd, monthly_budget_usd)
values (true, 'mock', false, 0, 0, 0)
on conflict (id) do update set
  execution_mode = 'mock', live_enabled = false,
  max_cost_per_task_usd = 0, daily_budget_usd = 0, monthly_budget_usd = 0,
  updated_at = now(), updated_by = 'genesis_safe_activation';

alter table private.enteros_runtime_controls enable row level security;
revoke all on table private.enteros_runtime_controls from public, anon, authenticated;
grant select on table private.enteros_runtime_controls to service_role;

create or replace function public.enteros_worker_runtime_controls()
returns table (
  execution_mode text, live_enabled boolean,
  max_cost_per_task_usd numeric, daily_budget_usd numeric, monthly_budget_usd numeric
)
language sql security definer set search_path = ''
as $function$
  select c.execution_mode, c.live_enabled, c.max_cost_per_task_usd,
         c.daily_budget_usd, c.monthly_budget_usd
  from private.enteros_runtime_controls c where c.id = true
$function$;
revoke all on function public.enteros_worker_runtime_controls() from public, anon, authenticated;
grant execute on function public.enteros_worker_runtime_controls() to service_role;

create or replace function private.enteros_dispatch_due_tasks()
returns integer language plpgsql security definer set search_path = ''
as $function$
declare
  v_project_url text;
  v_supabase_secret_key text;
  v_mode text;
  v_task record;
  v_sent integer := 0;
begin
  select execution_mode into v_mode
  from private.enteros_runtime_controls where id = true;
  if coalesce(v_mode, 'off') <> 'mock' then return 0; end if;

  select decrypted_secret into v_project_url
  from vault.decrypted_secrets where name = 'enteros_project_url' limit 1;
  select decrypted_secret into v_supabase_secret_key
  from vault.decrypted_secrets where name = 'enteros_worker_api_key' limit 1;
  if v_project_url is null or v_supabase_secret_key is null
     or v_supabase_secret_key not like 'sb_secret_%' then return -1; end if;

  for v_task in
    select q.id from public.enteros_task_queue q
    where q.status = 'queued'
      and coalesce(q.attempts, 0) < coalesce(q.max_attempts, 3)
      and (q.run_after is null or q.run_after <= pg_catalog.now())
      and q.payload ->> 'runtime_mode' = 'mock'
      and ((q.requires_approval = true and q.approval_status = 'approved')
        or (coalesce(q.requires_approval, false) = false and q.approval_status = 'not_required'))
    order by coalesce(q.priority, 0) desc, q.created_at asc limit 1
  loop
    perform net.http_post(
      url := v_project_url || '/functions/v1/Enteros-worker',
      headers := pg_catalog.jsonb_build_object('Content-Type','application/json','apikey',v_supabase_secret_key),
      body := pg_catalog.jsonb_build_object('task_id',v_task.id),
      timeout_milliseconds := 10000
    );
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end;
$function$;
revoke all on function private.enteros_dispatch_due_tasks() from public, anon, authenticated;
grant execute on function private.enteros_dispatch_due_tasks() to postgres, service_role;

do $schedule$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'enteros-safe-mock-dispatch';
  perform cron.schedule('enteros-safe-mock-dispatch', '* * * * *',
    'select private.enteros_dispatch_due_tasks();');
end
$schedule$;
