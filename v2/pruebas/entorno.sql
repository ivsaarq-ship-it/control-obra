-- Simula lo mínimo de Supabase en un Postgres local para probar 001_base.sql.
-- NO se ejecuta en Supabase.
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
end $$;
grant usage on schema auth to authenticated, anon;
grant usage, create on schema public to authenticated;

-- Ayudas para las pruebas.
create or replace function ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FALLÓ: %', p_msg; end if;
  raise notice 'OK  %', p_msg;
end $$;

create or replace function debe_fallar(p_sql text, p_patron text, p_msg text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm ~* p_patron then raise notice 'OK  % (rechazado: %)', p_msg, sqlerrm; return; end if;
    raise exception 'FALLÓ: % — error inesperado: %', p_msg, sqlerrm;
  end;
  raise exception 'FALLÓ: % — se permitió y no debía', p_msg;
end $$;
grant execute on function ok(boolean, text), debe_fallar(text, text, text) to authenticated;
