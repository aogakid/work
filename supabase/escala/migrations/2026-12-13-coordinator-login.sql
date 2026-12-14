-- Coordinator login + write access for the escala app.
-- Applied as migration `escala_coordinator_login_and_catalog_merge`.

-- Catalog tables were created after the initial RLS block, so they still allowed
-- any authenticated user to write. Lock them to coordinators like the rest.
alter table escala.services enable row level security;
alter table escala.locations enable row level security;

drop policy if exists services_public_read on escala.services;
create policy services_public_read on escala.services for select using (true);

drop policy if exists services_coordinator_write on escala.services;
create policy services_coordinator_write on escala.services for all
  using (escala.is_coordinator()) with check (escala.is_coordinator());

drop policy if exists locations_public_read on escala.locations;
create policy locations_public_read on escala.locations for select using (true);

drop policy if exists locations_coordinator_write on escala.locations;
create policy locations_coordinator_write on escala.locations for all
  using (escala.is_coordinator()) with check (escala.is_coordinator());

grant select on escala.services, escala.locations to anon, authenticated;
grant insert, update, delete on escala.services, escala.locations to authenticated;

-- Residents use the app without an account, so trade requests stay open to anon.
grant insert on escala.swap_requests to anon;

-- Residents must be able to read submitted requests after reload.
drop policy if exists swap_public_read on escala.swap_requests;
create policy swap_public_read on escala.swap_requests for select using (true);

-- Approving a trade deletes the previous allocation. Without ON DELETE SET NULL
-- the foreign key blocked that delete and left the resident with two allocations.
alter table escala.swap_requests drop constraint if exists swap_requests_current_allocation_id_fkey;
alter table escala.swap_requests add constraint swap_requests_current_allocation_id_fkey
  foreign key (current_allocation_id) references escala.allocations(id) on delete set null;

-- First login claims the coordinator role. Once one coordinator exists, the
-- function refuses further claims; later coordinators are added by SQL/admin.
create or replace function escala.claim_coordinator()
returns void
language plpgsql
security definer
set search_path = escala, public
as $$
begin
  if auth.uid() is null then
    raise exception 'Faça login para assumir a coordenação.';
  end if;
  if exists (select 1 from profiles where role = 'coordinator') then
    raise exception 'Já existe uma coordenação cadastrada.';
  end if;
  insert into profiles (id, role) values (auth.uid(), 'coordinator')
  on conflict (id) do update set role = 'coordinator';
end;
$$;

revoke all on function escala.claim_coordinator() from public;
grant execute on function escala.claim_coordinator() to authenticated;

-- Username/password sign-up without email: GoTrue requires a valid email and the
-- project has mailer confirmations enabled. This creates an already-confirmed
-- account for `<usuario>@aoga.app` so the app can keep the username-only flow.
create or replace function escala.criar_usuario_escala(p_usuario text, p_senha text)
returns boolean
language plpgsql
security definer
set search_path = auth, public, extensions
as $$
declare
  v_usuario text := lower(trim(p_usuario));
  v_email text;
  v_id uuid := gen_random_uuid();
begin
  if v_usuario !~ '^[a-z0-9][a-z0-9._-]{2,31}$' then
    raise exception 'Usuário inválido. Use de 3 a 32 caracteres: letras, números, ponto, hífen ou sublinhado.';
  end if;
  if length(p_senha) < 6 then
    raise exception 'A senha deve ter pelo menos 6 caracteres.';
  end if;
  v_email := v_usuario || '@aoga.app';
  if exists (select 1 from auth.users where lower(email) = v_email) then
    return false;
  end if;
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    crypt(p_senha, gen_salt('bf')),
    now(), '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  );
  insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id::text, v_id,
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
          'email', now(), now(), now());
  return true;
end;
$$;

revoke all on function escala.criar_usuario_escala(text, text) from public;
grant execute on function escala.criar_usuario_escala(text, text) to anon, authenticated;

-- Rename a catalog item and, when p_drop is given, merge another item into it:
-- repoint slot references, delete the duplicate row, then apply name/color.
create or replace function escala.merge_catalog_item(
  p_tipo text,
  p_keep uuid,
  p_drop uuid,
  p_name text,
  p_color text
)
returns void
language plpgsql
security invoker
set search_path = escala, public
as $$
begin
  if p_tipo = 'servico' then
    update slots
       set service_name = p_name,
           service_id = p_keep
     where service_id = p_keep
        or service_id = p_drop
        or service_name = (select name from services where id = p_keep);
    if p_drop is not null and p_drop <> p_keep then
      delete from services where id = p_drop;
    end if;
    update services set name = p_name, color = p_color where id = p_keep;
  elsif p_tipo = 'local' then
    update slots
       set location = p_name,
           location_id = p_keep
     where location_id = p_keep
        or location_id = p_drop
        or location = (select name from locations where id = p_keep);
    if p_drop is not null and p_drop <> p_keep then
      delete from locations where id = p_drop;
    end if;
    update locations set name = p_name, color = p_color where id = p_keep;
  else
    raise exception 'Tipo de catálogo inválido: %', p_tipo;
  end if;
end;
$$;

revoke all on function escala.merge_catalog_item(text, uuid, uuid, text, text) from public, anon;
grant execute on function escala.merge_catalog_item(text, uuid, uuid, text, text) to authenticated;
