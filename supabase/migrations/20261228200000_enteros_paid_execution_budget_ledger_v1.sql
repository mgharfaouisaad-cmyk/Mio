alter table public.enteros_task_queue
  add column if not exists retryable boolean not null default true,
  add column if not exists paid_execution_approved_at timestamptz,
  add column if not exists paid_execution_approved_by uuid,
  add column if not exists approved_budget_usd numeric(12,4) not null default 0,
  add column if not exists reserved_budget_usd numeric(12,4) not null default 0,
  add column if not exists actual_cost_usd numeric(12,4) not null default 0;

alter table public.enteros_task_queue
  add constraint enteros_task_queue_paid_costs_nonnegative
  check (approved_budget_usd >= 0 and reserved_budget_usd >= 0 and actual_cost_usd >= 0);

create table if not exists private.enteros_cost_ledger (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null unique references public.enteros_task_queue(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null default 'openai',
  model text,
  status text not null default 'reserved' check (status in ('reserved','settled','released','failed')),
  reserved_usd numeric(12,4) not null check (reserved_usd > 0),
  actual_cost_usd numeric(12,4) not null default 0 check (actual_cost_usd >= 0),
  usage jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  released_at timestamptz
);
create index if not exists enteros_cost_ledger_owner_created_idx on private.enteros_cost_ledger(owner_id,created_at);
alter table private.enteros_cost_ledger enable row level security;
revoke all on table private.enteros_cost_ledger from public, anon, authenticated;
grant select, insert, update on table private.enteros_cost_ledger to service_role;

create or replace function public.enteros_approve_paid_execution(p_task_id uuid,p_approved_budget_usd numeric)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_task record; v_control record;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_approved_budget_usd is null or p_approved_budget_usd <= 0 then raise exception 'A positive approved budget is required'; end if;
  select * into v_control from private.enteros_runtime_controls where id=true;
  if not found or v_control.execution_mode <> 'live' or v_control.live_enabled is distinct from true then raise exception 'Paid execution is globally disabled'; end if;
  if p_approved_budget_usd > v_control.max_cost_per_task_usd then raise exception 'Requested budget exceeds the global per-task ceiling'; end if;
  select * into v_task from public.enteros_task_queue where id=p_task_id and owner_id=auth.uid() for update;
  if not found then raise exception 'Task not found or not owned by caller'; end if;
  if v_task.status <> 'queued' then raise exception 'Only queued tasks can receive paid approval'; end if;
  update public.enteros_task_queue set paid_execution_approved_at=now(),paid_execution_approved_by=auth.uid(),approved_budget_usd=p_approved_budget_usd,updated_at=now() where id=p_task_id;
  return jsonb_build_object('success',true,'task_id',p_task_id,'approved_budget_usd',p_approved_budget_usd,'status','approved');
end;
$function$;
revoke all on function public.enteros_approve_paid_execution(uuid,numeric) from public, anon;
grant execute on function public.enteros_approve_paid_execution(uuid,numeric) to authenticated;

create or replace function public.enteros_reserve_paid_execution(p_task_id uuid,p_requested_usd numeric,p_provider text default 'openai',p_model text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_control record; v_task record; v_existing record; v_daily numeric(12,4); v_monthly numeric(12,4); v_reservation_id uuid;
begin
  select * into v_control from private.enteros_runtime_controls where id=true for update;
  if not found or v_control.execution_mode <> 'live' or v_control.live_enabled is distinct from true then raise exception 'LIVE execution is disabled'; end if;
  if p_requested_usd is null or p_requested_usd <= 0 then raise exception 'Reservation amount must be positive'; end if;
  select * into v_task from public.enteros_task_queue where id=p_task_id for update;
  if not found then raise exception 'Task not found'; end if;
  if v_task.status <> 'queued' then raise exception 'Task is not queued'; end if;
  if v_task.paid_execution_approved_at is null or v_task.paid_execution_approved_by is null or v_task.approved_budget_usd <= 0 then raise exception 'Explicit paid execution approval is required'; end if;
  if p_requested_usd > v_task.approved_budget_usd or p_requested_usd > v_control.max_cost_per_task_usd then raise exception 'Requested reservation exceeds approved or global per-task limit'; end if;
  select * into v_existing from private.enteros_cost_ledger where task_id=p_task_id;
  if found then return jsonb_build_object('success',true,'existing',true,'reservation_id',v_existing.id,'status',v_existing.status,'reserved_usd',v_existing.reserved_usd); end if;
  select coalesce(sum(case when status='reserved' then reserved_usd when status='settled' then actual_cost_usd else 0 end),0) into v_daily
  from private.enteros_cost_ledger where created_at >= date_trunc('day',now()) and status in ('reserved','settled');
  select coalesce(sum(case when status='reserved' then reserved_usd when status='settled' then actual_cost_usd else 0 end),0) into v_monthly
  from private.enteros_cost_ledger where created_at >= date_trunc('month',now()) and status in ('reserved','settled');
  if v_control.daily_budget_usd <= 0 or v_daily+p_requested_usd > v_control.daily_budget_usd then raise exception 'Daily budget limit reached or not configured'; end if;
  if v_control.monthly_budget_usd <= 0 or v_monthly+p_requested_usd > v_control.monthly_budget_usd then raise exception 'Monthly budget limit reached or not configured'; end if;
  insert into private.enteros_cost_ledger(task_id,owner_id,provider,model,status,reserved_usd)
  values(p_task_id,v_task.owner_id,coalesce(nullif(p_provider,''),'openai'),p_model,'reserved',p_requested_usd) returning id into v_reservation_id;
  update public.enteros_task_queue set reserved_budget_usd=p_requested_usd,updated_at=now() where id=p_task_id;
  return jsonb_build_object('success',true,'existing',false,'reservation_id',v_reservation_id,'status','reserved','reserved_usd',p_requested_usd);
end;
$function$;
revoke all on function public.enteros_reserve_paid_execution(uuid,numeric,text,text) from public, anon, authenticated;
grant execute on function public.enteros_reserve_paid_execution(uuid,numeric,text,text) to service_role;

create or replace function public.enteros_settle_paid_execution(p_task_id uuid,p_actual_cost_usd numeric,p_usage jsonb default '{}'::jsonb,p_model text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_ledger record;
begin
  if p_actual_cost_usd is null or p_actual_cost_usd < 0 then raise exception 'Actual cost must be non-negative'; end if;
  select * into v_ledger from private.enteros_cost_ledger where task_id=p_task_id for update;
  if not found then raise exception 'Cost reservation not found'; end if;
  if v_ledger.status='settled' then return jsonb_build_object('success',true,'existing',true,'status','settled','actual_cost_usd',v_ledger.actual_cost_usd); end if;
  if v_ledger.status <> 'reserved' then raise exception 'Reservation is not active'; end if;
  if p_actual_cost_usd > v_ledger.reserved_usd then raise exception 'Actual cost exceeds reserved amount; execution must be treated as budget breach'; end if;
  update private.enteros_cost_ledger set status='settled',actual_cost_usd=p_actual_cost_usd,usage=coalesce(p_usage,'{}'::jsonb),model=coalesce(p_model,model),settled_at=now() where task_id=p_task_id;
  update public.enteros_task_queue set actual_cost_usd=p_actual_cost_usd,updated_at=now() where id=p_task_id;
  return jsonb_build_object('success',true,'status','settled','actual_cost_usd',p_actual_cost_usd);
end;
$function$;
revoke all on function public.enteros_settle_paid_execution(uuid,numeric,jsonb,text) from public, anon, authenticated;
grant execute on function public.enteros_settle_paid_execution(uuid,numeric,jsonb,text) to service_role;

create or replace function public.enteros_release_paid_execution(p_task_id uuid,p_reason text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_ledger record;
begin
  select * into v_ledger from private.enteros_cost_ledger where task_id=p_task_id for update;
  if not found then return jsonb_build_object('success',true,'status','no_reservation'); end if;
  if v_ledger.status='released' then return jsonb_build_object('success',true,'status','released','existing',true); end if;
  if v_ledger.status <> 'reserved' then raise exception 'Only an active reservation can be released'; end if;
  update private.enteros_cost_ledger set status='released',released_at=now(),usage=jsonb_build_object('release_reason',coalesce(p_reason,'not supplied')) where task_id=p_task_id;
  update public.enteros_task_queue set reserved_budget_usd=0,updated_at=now() where id=p_task_id;
  return jsonb_build_object('success',true,'status','released');
end;
$function$;
revoke all on function public.enteros_release_paid_execution(uuid,text) from public, anon, authenticated;
grant execute on function public.enteros_release_paid_execution(uuid,text) to service_role;
