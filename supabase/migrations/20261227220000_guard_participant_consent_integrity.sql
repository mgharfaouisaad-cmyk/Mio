-- Prevent program owners from forging participant acceptance or aggregate consent
-- through direct PostgREST table writes.
--
-- The participant-facing SECURITY DEFINER RPCs remain the authorized path:
--   - benchmark_respond_invitation()
--   - benchmark_add_pilot_participant_v2() (creates invited / no-consent rows)
--
-- Important limitation: this does not prove that the person opening a bearer
-- invitation link is the intended invitee. The current UI exposes the link to
-- the organizer for manual delivery. Verified invitee identity requires a
-- separate delivery/verification flow before the product can claim it.

create or replace function public.benchmark_guard_participant_state()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.participation_status <> 'invited'
         or new.consent_to_aggregate is true then
        raise exception 'participant_state_must_be_created_as_invited_without_consent'
          using errcode = '42501';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.participation_status is distinct from old.participation_status
         or new.consent_to_aggregate is distinct from old.consent_to_aggregate then
        raise exception 'participant_acceptance_and_consent_require_participant_response'
          using errcode = '42501';
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.benchmark_guard_participant_state() from public, anon, authenticated;

drop trigger if exists benchmark_guard_participant_state on public.benchmark_study_subjects;
create trigger benchmark_guard_participant_state
before insert or update of participation_status, consent_to_aggregate
on public.benchmark_study_subjects
for each row
execute function public.benchmark_guard_participant_state();

comment on function public.benchmark_guard_participant_state() is
  'Blocks direct anon/authenticated writes that forge participant acceptance or aggregate consent; participant response SECURITY DEFINER RPCs remain the controlled path.';

create or replace function public.benchmark_guard_invitation_state()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and tg_op = 'UPDATE' then
    if new.id is distinct from old.id
       or new.owner_id is distinct from old.owner_id
       or new.study_subject_id is distinct from old.study_subject_id
       or new.invitee_email is distinct from old.invitee_email
       or new.token_hash is distinct from old.token_hash
       or new.expires_at is distinct from old.expires_at
       or new.accepted_at is distinct from old.accepted_at
       or new.responded_at is distinct from old.responded_at
       or new.response_status is distinct from old.response_status
       or new.created_at is distinct from old.created_at then
      raise exception 'invitation_response_state_requires_participant_response'
        using errcode = '42501';
    end if;

    -- Organizers may revoke an invitation once; they may not silently restore it.
    if new.revoked_at is distinct from old.revoked_at
       and (old.revoked_at is not null or new.revoked_at is null) then
      raise exception 'invitation_revocation_is_one_way'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.benchmark_guard_invitation_state() from public, anon, authenticated;

drop trigger if exists benchmark_guard_invitation_state on public.benchmark_invitations;
create trigger benchmark_guard_invitation_state
before update on public.benchmark_invitations
for each row
execute function public.benchmark_guard_invitation_state();

comment on function public.benchmark_guard_invitation_state() is
  'Allows organizers to revoke an invitation but blocks direct edits to participant response and token state.';
