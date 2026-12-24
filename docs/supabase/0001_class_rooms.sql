-- 공부 캐릭터 카드 — Phase 4(선택) 여러 기기 실시간 학급 분포
-- Supabase SQL Editor에서 실행하거나 supabase db push로 적용합니다.
--
-- 원칙
-- - 저장 데이터는 방 코드, 교사용 host token 해시, 랜덤 익명 voter id, 유형 코드, 시각뿐입니다.
--   이름·점수·답변·별명·기기 정보는 저장하지 않습니다.
-- - 원시 테이블은 RLS를 켜고 anon/authenticated 정책을 만들지 않아 직접 조회·수정을 막습니다.
-- - anon은 아래 security definer RPC 4개만 실행할 수 있습니다.
-- - 방은 만든 뒤 24시간이 지나면 만료되며, 새 방을 만들 때 만료된 방과 제출 기록을 정리합니다.
-- - 클라이언트: src/realtime/room.ts (VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY 설정 시에만 켜짐)

create extension if not exists pgcrypto;

create table if not exists public.class_rooms (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  host_token_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  closed_at timestamptz
);

create table if not exists public.class_submissions (
  id bigserial primary key,
  room_code text not null references public.class_rooms(code) on delete cascade,
  voter_id text not null check (voter_id ~ '^[a-f0-9]{8,64}$'),
  type_code text not null check (type_code in ('MPS', 'MPT', 'MIS', 'MIT', 'EPS', 'EPT', 'EIS', 'EIT')),
  created_at timestamptz not null default now(),
  unique (room_code, voter_id)
);

create index if not exists class_submissions_room_code_idx
  on public.class_submissions (room_code);

alter table public.class_rooms enable row level security;
alter table public.class_submissions enable row level security;

revoke all on table public.class_rooms from anon, authenticated;
revoke all on table public.class_submissions from anon, authenticated;
revoke all on sequence public.class_submissions_id_seq from anon, authenticated;

-- 방 만들기: 6자리 코드(혼동 문자 O/0/I/1 제외)를 만들어 돌려준다. host token은 해시만 저장한다.
create or replace function public.class_create_room(p_host_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text;
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_attempt integer;
  v_expires timestamptz;
begin
  if p_host_token is null or char_length(p_host_token) < 16 or char_length(p_host_token) > 128 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  delete from public.class_rooms where expires_at < now();
  v_expires := now() + interval '24 hours';

  for v_attempt in 1..20 loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    begin
      insert into public.class_rooms (code, host_token_hash, expires_at)
      values (v_code, encode(digest(p_host_token, 'sha256'), 'hex'), v_expires);
      return jsonb_build_object('ok', true, 'code', v_code, 'expires_at', v_expires);
    exception when unique_violation then
      -- 같은 코드가 이미 있으면 다른 코드로 다시 시도한다.
    end;
  end loop;

  return jsonb_build_object('ok', false, 'error', 'invalid');
end;
$$;

-- 학생 익명 제출: 같은 방에서 같은 voter id는 한 번만 집계한다.
create or replace function public.class_add_type(p_code text, p_voter_id text, p_type text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room public.class_rooms%rowtype;
  v_inserted integer;
  v_participants integer;
begin
  if p_code is null or p_code !~ '^[A-HJ-NP-Z2-9]{6}$'
    or p_voter_id is null or p_voter_id !~ '^[a-f0-9]{8,64}$'
    or p_type is null or p_type not in ('MPS', 'MPT', 'MIS', 'MIT', 'EPS', 'EPT', 'EIS', 'EIT') then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  select * into v_room from public.class_rooms where code = p_code;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_room.closed_at is not null or v_room.expires_at <= now() then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;

  insert into public.class_submissions (room_code, voter_id, type_code)
  values (p_code, p_voter_id, p_type)
  on conflict (room_code, voter_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then
    return jsonb_build_object('ok', false, 'error', 'duplicate');
  end if;

  select count(*)::int into v_participants
  from public.class_submissions
  where room_code = p_code;

  return jsonb_build_object('ok', true, 'participants', v_participants);
end;
$$;

-- 교사 집계: host token 해시가 맞을 때만 유형별 인원을 돌려준다.
create or replace function public.class_tally(p_code text, p_host_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room public.class_rooms%rowtype;
  v_counts jsonb;
  v_participants integer;
begin
  if p_code is null or p_host_token is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  select * into v_room from public.class_rooms where code = p_code;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_room.host_token_hash <> encode(digest(p_host_token, 'sha256'), 'hex') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if v_room.closed_at is not null or v_room.expires_at <= now() then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;

  select jsonb_build_object(
    'MPS', count(*) filter (where type_code = 'MPS'),
    'MPT', count(*) filter (where type_code = 'MPT'),
    'MIS', count(*) filter (where type_code = 'MIS'),
    'MIT', count(*) filter (where type_code = 'MIT'),
    'EPS', count(*) filter (where type_code = 'EPS'),
    'EPT', count(*) filter (where type_code = 'EPT'),
    'EIS', count(*) filter (where type_code = 'EIS'),
    'EIT', count(*) filter (where type_code = 'EIT')
  ),
  count(*)::int
  into v_counts, v_participants
  from public.class_submissions
  where room_code = p_code;

  return jsonb_build_object(
    'ok', true,
    'counts', v_counts,
    'participants', v_participants,
    'expires_at', v_room.expires_at
  );
end;
$$;

-- 교사가 방 닫기: 닫아도 기록은 남기지 않고 24시간 뒤 자동 삭제된다.
create or replace function public.class_close_room(p_code text, p_host_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room public.class_rooms%rowtype;
begin
  if p_code is null or p_host_token is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  select * into v_room from public.class_rooms where code = p_code;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_room.host_token_hash <> encode(digest(p_host_token, 'sha256'), 'hex') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  update public.class_rooms
  set closed_at = coalesce(closed_at, now())
  where code = p_code;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.class_create_room(text) from public;
revoke all on function public.class_add_type(text, text, text) from public;
revoke all on function public.class_tally(text, text) from public;
revoke all on function public.class_close_room(text, text) from public;

grant execute on function public.class_create_room(text) to anon;
grant execute on function public.class_add_type(text, text, text) to anon;
grant execute on function public.class_tally(text, text) to anon;
grant execute on function public.class_close_room(text, text) to anon;
