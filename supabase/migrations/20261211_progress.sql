-- Postęp nauki w chmurze. Każdy użytkownik widzi i zmienia tylko swoje wiersze (RLS).

-- Stan apki: jeden wiersz na klucz (karty, ustawienia, przegląd HSK 1–2 …), wartość jako JSON.
create table public.state (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key in ('cards', 'settings', 'triage', 'intro', 'exlog', 'prio', 'reports')),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- Historia powtórek: tylko dopisywanie, wiersz na ocenę.
create table public.review_log (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  t bigint not null,
  k text not null,
  r smallint not null check (r between 1 and 4),
  s smallint not null check (s between 0 and 3),
  i double precision not null,
  tr smallint,
  created_at timestamptz not null default now(),
  primary key (user_id, t, k)
);
create index review_log_user_created on public.review_log (user_id, created_at);

-- bez logowania nie ma dostępu do tabel (ani do ich opisu w GraphQL)
revoke all on table public.state, public.review_log from anon;

alter table public.state enable row level security;
alter table public.review_log enable row level security;

create policy "swój stan" on public.state for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "swoja historia" on public.review_log for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Czas zmiany zawsze z serwera (zegary telefonów bywają różne).
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger state_touch before insert or update on public.state
  for each row execute function public.touch_updated_at();

-- Codzienne „pukanie” z GitHub Actions, żeby darmowy projekt nie został uśpiony po tygodniu bez ruchu.
create function public.ping() returns integer
language sql stable set search_path = '' as $$ select 1 $$;
grant execute on function public.ping() to anon, authenticated;

-- Apka jest dla jednej osoby: po założeniu pierwszego konta rejestracja się zamyka.
create function public.only_one_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users) then
    raise exception 'Na tej apce jest już konto';
  end if;
  return new;
end $$;
revoke execute on function public.only_one_account() from public, anon, authenticated;
create trigger only_one_account before insert on auth.users
  for each row execute function public.only_one_account();
