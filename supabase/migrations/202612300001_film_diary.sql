create table public.viewings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  film jsonb not null check (jsonb_typeof(film) = 'object' and film ? 'id'),
  watched_on date not null,
  rating numeric(2,1) not null check (rating between 1 and 5 and mod(rating * 2, 1) = 0),
  review text not null default '' check (char_length(review) <= 2000)
);

create table public.film_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 100),
  share_token uuid unique
);

create table public.film_trailers (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  film_id integer not null check (film_id > 0),
  links jsonb not null check (jsonb_typeof(links) = 'object' and links - 'en' - 'de' = '{}'::jsonb),
  primary key (owner_id, film_id)
);

create index viewings_owner_date_idx on public.viewings (owner_id, watched_on desc);
create index film_lists_owner_idx on public.film_lists (owner_id);

alter table public.viewings enable row level security;
alter table public.film_lists enable row level security;
alter table public.film_trailers enable row level security;

revoke all on public.viewings, public.film_lists, public.film_trailers from public, anon, authenticated;
grant select, insert, update, delete on public.viewings, public.film_lists, public.film_trailers to authenticated;

create policy viewings_owner on public.viewings for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy lists_owner on public.film_lists for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy trailers_owner on public.film_trailers for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create function public.shared_film_list(token uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'title', list.title,
    'description', list.description,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'film', (entry.item -> 'film') || jsonb_build_object('trailers',
          coalesce(entry.item -> 'film' -> 'trailers', '{}'::jsonb) || coalesce(trailers.links, '{}'::jsonb)),
        'recommendation', entry.item ->> 'recommendation'
      ) order by entry.position)
      from jsonb_array_elements(list.items) with ordinality as entry(item, position)
      left join public.film_trailers trailers on trailers.owner_id = list.owner_id
        and trailers.film_id::text = entry.item -> 'film' ->> 'id'
    ), '[]'::jsonb)
  )
  from public.film_lists list
  where list.share_token = token;
$$;

revoke all on function public.shared_film_list(uuid) from public;
grant execute on function public.shared_film_list(uuid) to anon, authenticated;
