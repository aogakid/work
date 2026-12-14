-- Applied as migration `escala_hardening_and_merge_match`.

-- Match both kept and dropped catalog names in merge_catalog_item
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
        or service_name = (select name from services where id = p_keep)
        or (p_drop is not null and service_name = (select name from services where id = p_drop));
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
        or location = (select name from locations where id = p_keep)
        or (p_drop is not null and location = (select name from locations where id = p_drop));
    if p_drop is not null and p_drop <> p_keep then
      delete from locations where id = p_drop;
    end if;
    update locations set name = p_name, color = p_color where id = p_keep;
  else
    raise exception 'Tipo de catálogo inválido: %', p_tipo;
  end if;
end;
$$;

-- Tighten criar_usuario_escala so anon cannot create accounts once a coordinator exists
create or replace function escala.criar_usuario_escala(p_usuario text, p_senha text)
returns boolean
language plpgsql
security definer
set search_path = auth, escala, public, extensions
as $$
declare
  v_usuario text := lower(trim(p_usuario));
  v_email text;
  v_id uuid := gen_random_uuid();
begin
  if exists (select 1 from escala.profiles where role = 'coordinator') then
    raise exception 'Cadastro desativado: já existe uma coordenação cadastrada.';
  end if;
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
