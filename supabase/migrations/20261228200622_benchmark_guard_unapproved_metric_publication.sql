-- GENESIS Benchmark publication guard.
-- A metric aggregate cannot be published until at least one active comparison
-- rule for that metric has passed explicit methodology review.
create or replace function public.benchmark_guard_aggregate_publication()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if new.status = 'published' and not exists (
    select 1
    from public.benchmark_metric_comparison_rules r
    where r.metric_id = new.metric_id
      and r.active is true
      and r.review_status = 'approved'
  ) then
    raise exception 'benchmark_metric_methodology_not_approved'
      using errcode = '23514';
  end if;
  return new;
end;
$function$;

drop trigger if exists benchmark_aggregate_publication_guard
  on public.benchmark_aggregate_results;

create trigger benchmark_aggregate_publication_guard
before insert or update of status, metric_id
on public.benchmark_aggregate_results
for each row
execute function public.benchmark_guard_aggregate_publication();

revoke all on function public.benchmark_guard_aggregate_publication() from public, anon, authenticated;
grant execute on function public.benchmark_guard_aggregate_publication() to service_role;