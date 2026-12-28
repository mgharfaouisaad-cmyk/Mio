create or replace function public.enteros_decide_approval(
  p_task_id uuid,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_task public.enteros_task_queue%rowtype;
  v_new_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_decision is null or p_decision not in ('approved','rejected') then raise exception 'Invalid decision' using errcode='22023'; end if;
  if p_note is not null and pg_catalog.length(p_note)>2000 then raise exception 'Approval note exceeds 2000 characters' using errcode='22023'; end if;

  select * into v_task from public.enteros_task_queue
  where id=p_task_id and owner_id=auth.uid() for update;
  if not found then raise exception 'Task not found or access denied' using errcode='42501'; end if;
  if v_task.approval_status <> 'pending' or v_task.requires_approval is not true then
    raise exception 'Task is not awaiting approval' using errcode='22023';
  end if;

  -- The queue status constraint has no "rejected" state.
  -- Keep the decision in approval_status and use cancelled as the terminal queue state.
  v_new_status := case when p_decision='rejected' then 'cancelled' else 'queued' end;

  update public.enteros_task_queue
  set approval_status=p_decision,
      approved_at=case when p_decision='approved' then pg_catalog.now() else null end,
      approved_by=auth.uid(),approval_note=p_note,status=v_new_status,updated_at=pg_catalog.now()
  where id=p_task_id;

  insert into public.enteros_activity_logs(owner_id,mission_id,agent_id,event_type,details)
  values(v_task.owner_id,v_task.mission_id,v_task.agent_id,'task_approval_decided',
    pg_catalog.jsonb_build_object('task_id',p_task_id,'decision',p_decision,'queue_status',v_new_status));

  return pg_catalog.jsonb_build_object('success',true,'decision',p_decision,'queue_status',v_new_status,'task_id',p_task_id);
end;
$function$;
revoke all on function public.enteros_decide_approval(uuid,text,text) from public, anon;
grant execute on function public.enteros_decide_approval(uuid,text,text) to authenticated, service_role;
