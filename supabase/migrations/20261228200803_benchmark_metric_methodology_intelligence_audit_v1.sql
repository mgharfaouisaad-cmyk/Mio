create or replace function public.benchmark_metric_methodology_audit()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  with visible_metrics as (
    select m.id,m.metric_code,m.name,m.category,m.value_type,m.unit,
           r.id as rule_id,r.review_status,r.normalization_method,
           r.canonical_unit,r.denominator,r.period_granularity,
           r.required_dimensions,r.minimum_sample_size,r.methodology
    from public.benchmark_metric_catalog m
    left join lateral (
      select x.* from public.benchmark_metric_comparison_rules x
      where x.metric_id=m.id and x.active is true
      order by x.definition_version desc,x.updated_at desc limit 1
    ) r on true
    where m.active is true
  ), assessed as (
    select *,
      array_remove(array[
        case when rule_id is null then 'comparison_rule_missing' end,
        case when rule_id is not null and review_status <> 'approved' then 'methodology_not_approved' end,
        case when denominator is null or pg_catalog.btrim(denominator)='' then 'denominator_missing' end,
        case when normalization_method is null or normalization_method='none' then 'normalization_not_defined' end,
        case when canonical_unit is null or pg_catalog.btrim(canonical_unit)='' then 'canonical_unit_missing' end,
        case when required_dimensions is null or required_dimensions='[]'::jsonb then 'dimensions_missing' end,
        case when methodology is null or pg_catalog.btrim(methodology)='' then 'methodology_description_missing' end,
        case when minimum_sample_size < 10 then 'sample_threshold_below_privacy_floor' end
      ],null) as blockers
    from visible_metrics
  )
  select pg_catalog.jsonb_build_object(
    'engine','benchmark_methodology_audit_v1',
    'generated_at',pg_catalog.now(),
    'metrics_total',(select count(*) from assessed),
    'metrics_approved',(select count(*) from assessed where rule_id is not null and review_status='approved'),
    'metrics_blocked',(select count(*) from assessed where pg_catalog.cardinality(blockers)>0),
    'metrics_ready_for_human_review',(select count(*) from assessed where pg_catalog.cardinality(blockers)=0),
    'blocker_counts',(select coalesce(pg_catalog.jsonb_object_agg(k,v),'{}'::jsonb) from (
      select blocker as k,count(*) as v from assessed cross join lateral pg_catalog.unnest(blockers) blocker group by blocker
    ) counts),
    'items',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'metric_code',metric_code,'name',name,'category',category,'unit',unit,
      'review_status',coalesce(review_status,'missing_rule'),
      'decision',case when pg_catalog.cardinality(blockers)=0 then 'ready_for_human_review' else 'blocked' end,
      'blockers',pg_catalog.to_jsonb(blockers)
    ) order by category,metric_code),'[]'::jsonb) from assessed)
  );
$function$;
revoke all on function public.benchmark_metric_methodology_audit() from public,anon;
grant execute on function public.benchmark_metric_methodology_audit() to authenticated,service_role;
