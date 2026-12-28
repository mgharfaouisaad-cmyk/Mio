create table if not exists private.enteros_orchestration_plans (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.enteros_missions(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  plan_version integer not null default 1 check (plan_version > 0),
  status text not null default 'prepared' check (status in ('prepared','running','completed','failed','cancelled')),
  plan jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (mission_id, plan_version)
);

alter table public.enteros_task_queue
  add column if not exists orchestration_plan_id uuid
    references private.enteros_orchestration_plans(id) on delete cascade,
  add column if not exists orchestration_step_key text;

create unique index if not exists enteros_task_queue_plan_step_uq
  on public.enteros_task_queue(orchestration_plan_id, orchestration_step_key)
  where orchestration_plan_id is not null and orchestration_step_key is not null;

alter table private.enteros_orchestration_plans enable row level security;
revoke all on table private.enteros_orchestration_plans from public, anon, authenticated;
grant select, insert, update on table private.enteros_orchestration_plans to service_role;

create or replace function public.enteros_prepare_mock_plan(p_mission_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_control record;
  v_mission record;
  v_plan_id uuid;
  v_created integer := 0;
  v_steps jsonb;
  v_step record;
begin
  select * into v_control from private.enteros_runtime_controls where id = true;
  if not found or v_control.execution_mode <> 'mock'
     or v_control.live_enabled is distinct from false
     or v_control.max_cost_per_task_usd <> 0
     or v_control.daily_budget_usd <> 0
     or v_control.monthly_budget_usd <> 0 then
    raise exception 'MOCK runtime safety gate is not active';
  end if;

  select id, owner_id, title, instructions, status, agent_id, priority, business_id
  into v_mission from public.enteros_missions where id = p_mission_id;
  if not found then raise exception 'Mission not found'; end if;
  if v_mission.status in ('cancelled','completed') then
    raise exception 'Mission status % cannot be planned', v_mission.status;
  end if;

  v_steps := jsonb_build_array(
    jsonb_build_object('key','source_inventory','agent','research','type','mock_source_inventory','title','Inventaire des sources','objective','Lister les sources et tables pertinentes, leur disponibilité et leurs limites.','deliverable','source_inventory'),
    jsonb_build_object('key','data_quality','agent','analyst','type','mock_data_quality_review','title','Contrôle de disponibilité et qualité','objective','Distinguer les données présentes, absentes, incomplètes et non vérifiables.','deliverable','data_quality_register'),
    jsonb_build_object('key','risk_review','agent','control','type','mock_risk_review','title','Analyse des risques et contrôles','objective','Identifier les risques opérationnels, financiers, de sécurité et de gouvernance à vérifier.','deliverable','risk_register'),
    jsonb_build_object('key','opportunity_review','agent','director','type','mock_opportunity_review','title','Registre des opportunités','objective','Préparer les opportunités et automatisations à étudier, sans inventer de preuves.','deliverable','opportunity_register'),
    jsonb_build_object('key','executive_synthesis','agent','analyst','type','mock_executive_synthesis','title','Synthèse et plan d’action','objective','Assembler les constats, les limites de preuve et les actions prioritaires en plan de 30 jours.','deliverable','executive_diagnostic')
  );

  insert into private.enteros_orchestration_plans
    (mission_id, owner_id, plan_version, status, plan)
  values
    (v_mission.id, v_mission.owner_id, 1, 'prepared',
     jsonb_build_object('execution_mode','mock','mission_title',v_mission.title,'steps',v_steps,'external_actions_allowed',false,'paid_api_calls_allowed',false))
  on conflict (mission_id, plan_version) do update set updated_at = pg_catalog.now()
  returning id into v_plan_id;

  if v_plan_id is null then
    select id into v_plan_id from private.enteros_orchestration_plans
    where mission_id = v_mission.id and plan_version = 1;
  end if;

  for v_step in
    select * from jsonb_to_recordset(v_steps)
      as x(key text, agent text, type text, title text, objective text, deliverable text)
  loop
    insert into public.enteros_task_queue
      (owner_id, mission_id, task_type, payload, status, attempts, max_attempts,
       run_after, agent_id, business_id, priority, requires_approval, approval_status,
       orchestration_plan_id, orchestration_step_key, updated_at)
    values
      (v_mission.owner_id, v_mission.id, v_step.type,
       jsonb_build_object(
         'runtime_mode','mock','orchestration_step_key',v_step.key,
         'step_title',v_step.title,'objective',v_step.objective,
         'deliverable',v_step.deliverable,'mission_title',v_mission.title,
         'mission_instructions',coalesce(v_mission.instructions,''),
         'external_actions_allowed',false,'paid_api_calls_allowed',false,
         'evidence_policy','Do not invent facts, measurements, sources, or outcomes. Mark unknowns as unknown.'
       ),
       'queued',0,1,pg_catalog.now(),v_step.agent,v_mission.business_id,
       greatest(1,least(5,coalesce(v_mission.priority,3))),false,'not_required',
       v_plan_id,v_step.key,pg_catalog.now())
    on conflict (orchestration_plan_id, orchestration_step_key)
      where orchestration_plan_id is not null and orchestration_step_key is not null
      do nothing;
    if found then v_created := v_created + 1; end if;
  end loop;

  insert into public.enteros_activity_logs(owner_id,mission_id,agent_id,event_type,details)
  values (v_mission.owner_id,v_mission.id,'director','mock_plan_prepared',
    jsonb_build_object('plan_id',v_plan_id,'steps',5,'tasks_created',v_created,'execution_mode','mock'));

  return jsonb_build_object('success',true,'execution_mode','mock','plan_id',v_plan_id,
    'mission_id',v_mission.id,'mission_title',v_mission.title,'steps_total',5,
    'tasks_created',v_created,'tasks',v_steps,'paid_api_calls_allowed',false,'external_actions_allowed',false);
end;
$function$;
revoke all on function public.enteros_prepare_mock_plan(uuid) from public, anon, authenticated;
grant execute on function public.enteros_prepare_mock_plan(uuid) to service_role;
