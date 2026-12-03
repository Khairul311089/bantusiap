-- Apply only to the BantuSiap database. Clients call the three public RPCs.
create schema if not exists mentoring_private;
revoke all on schema mentoring_private from public;
grant usage on schema mentoring_private to anon, authenticated;
create table mentoring_private.rooms (
  id uuid primary key,
  learner_key bytea not null,
  mentor_key bytea not null,
  revision integer not null default 1,
  notes jsonb not null,
  created_at timestamptz not null default now()
);
alter table mentoring_private.rooms enable row level security;
revoke all on mentoring_private.rooms from public, anon, authenticated;
create index mentoring_rooms_created on mentoring_private.rooms(created_at);

create function mentoring_private.field(value text, max_length int) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if value is null or length(trim(value)) not between 1 and max_length then
    raise exception 'Kolom latihan kosong atau terlalu panjang.';
  end if;
  return trim(value);
end $$;

create function mentoring_private.create_room(room_id uuid, learner text, mentor text, goal text, start_text text)
returns integer language plpgsql security definer set search_path = '' as $$
declare l bytea; m bytea; existing integer;
begin
  if learner is null or mentor is null or learner !~ '^[0-9a-f]{64}$' or mentor !~ '^[0-9a-f]{64}$' or learner=mentor then
    raise exception 'Kunci undangan tidak valid.';
  end if;
  l := sha256(convert_to(learner,'UTF8')); m := sha256(convert_to(mentor,'UTF8'));
  perform pg_advisory_xact_lock(823671242);
  select revision into existing from mentoring_private.rooms where id=room_id and learner_key=l and mentor_key=m;
  if found then return existing; end if;
  delete from mentoring_private.rooms where created_at < now()-interval '60 days';
  -- Keep anonymous pilot storage bounded, including concurrent registrations.
  if (select count(*) from mentoring_private.rooms where created_at > now()-interval '1 day') >= 500 then
    raise exception 'Kuota sesi bersama hari ini penuh. Gunakan latihan lewat salinan tautan.';
  end if;
  insert into mentoring_private.rooms(id,learner_key,mentor_key,notes)
  values(room_id,l,m,jsonb_build_object('goal',mentoring_private.field(goal,240),'start',mentoring_private.field(start_text,360)));
  return 1;
end $$;

create function mentoring_private.room_state(room_id uuid, access_key text, expected integer, changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r mentoring_private.rooms; actor text; digest_key bytea; result jsonb; action text;
begin
  if access_key is null or access_key !~ '^[0-9a-f]{64}$' then raise exception 'Tautan sesi tidak berlaku.'; end if;
  digest_key := sha256(convert_to(access_key,'UTF8'));
  select * into r from mentoring_private.rooms where id=room_id and created_at > now()-interval '60 days'
    and digest_key in (learner_key,mentor_key) for update;
  if not found then raise exception 'Tautan sesi tidak berlaku.'; end if;
  actor := case when digest_key=r.learner_key then 'peserta' else 'mentor' end;
  result := r.notes;
  if changes is not null then
    if expected is distinct from r.revision then raise exception 'Catatan sudah diperbarui. Muat perkembangan terbaru.'; end if;
    action := changes->>'action';
    if actor='mentor' and action='propose' and not result ? 'advice' then
      result := result || jsonb_build_object('advice',mentoring_private.field(changes->>'advice',480),'schedule',mentoring_private.field(changes->>'schedule',120));
    elsif actor='peserta' and action='agree' and result ? 'advice' and not result ? 'agreed' then
      result := result || jsonb_build_object('agreed',mentoring_private.field(changes->>'agreed',240));
    elsif actor='peserta' and action='practice' and result ? 'agreed' and not result ? 'practice' then
      result := result || jsonb_build_object('practice',mentoring_private.field(changes->>'practice',480));
    elsif actor='mentor' and action in ('revise','finish') and result ? 'practice' and not result ? 'review' then
      if action='revise' then result := (result-'practice') || jsonb_build_object('revision',mentoring_private.field(changes->>'review',480));
      else result := result || jsonb_build_object('review',mentoring_private.field(changes->>'review',480)); end if;
    else raise exception 'Tindakan ini tidak tersedia untuk peran atau tahap Anda.'; end if;
    update mentoring_private.rooms set revision=revision+1,notes=result where id=r.id returning revision into r.revision;
  end if;
  return jsonb_build_object('role',actor,'revision',r.revision,'notes',result);
end $$;

create function public.bs_create_room(room_id uuid,learner text,mentor text,goal text,start_text text)
returns integer language sql security invoker set search_path='' as $$
  select mentoring_private.create_room(room_id,learner,mentor,goal,start_text);
$$;
create function public.bs_read_room(room_id uuid,access_key text)
returns jsonb language sql security invoker set search_path='' as $$
  select mentoring_private.room_state(room_id,access_key,null,null);
$$;
create function public.bs_update_room(room_id uuid,access_key text,expected integer,changes jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select mentoring_private.room_state(room_id,access_key,expected,changes);
$$;
revoke all on all functions in schema mentoring_private from public;
grant execute on function mentoring_private.create_room(uuid,text,text,text,text), mentoring_private.room_state(uuid,text,integer,jsonb) to anon, authenticated;
revoke all on function public.bs_create_room(uuid,text,text,text,text), public.bs_read_room(uuid,text), public.bs_update_room(uuid,text,integer,jsonb) from public;
grant execute on function public.bs_create_room(uuid,text,text,text,text), public.bs_read_room(uuid,text), public.bs_update_room(uuid,text,integer,jsonb) to anon, authenticated;
