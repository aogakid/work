create or replace function escala.atribuir_nome_planilha_em_massa(p_raw_name text, p_resident_id uuid)
returns integer
language plpgsql
security invoker
set search_path = escala, public
as $$
declare
  v_allocation record;
  v_total integer := 0;
begin
  if p_raw_name is null or p_raw_name = '' then
    raise exception 'Nome bruto inválido.';
  end if;

  if not exists (select 1 from escala.residents where id = p_resident_id) then
    raise exception 'Residente não encontrado.';
  end if;

  for v_allocation in
    select a.id, a.slot_id, a.month_id, s.name as slot_name
    from escala.allocations a
    join escala.slots s on s.id = a.slot_id
    where a.resident_id is null and a.raw_name = p_raw_name
    order by a.month_id, a.slot_id, a.id
    for update of a
  loop
    if exists (
      select 1 from escala.allocations existing
      where existing.resident_id = p_resident_id
        and existing.slot_id = v_allocation.slot_id
        and existing.month_id = v_allocation.month_id
    ) then
      delete from escala.allocations where id = v_allocation.id;
    else
      update escala.allocations
      set resident_id = p_resident_id, raw_name = null, source = 'coordenacao'
      where id = v_allocation.id;

      insert into escala.resident_months(resident_id, month_id, status, source_text)
      values (p_resident_id, v_allocation.month_id, 'rotation', v_allocation.slot_name)
      on conflict (resident_id, month_id) do update
      set status = excluded.status, source_text = excluded.source_text;
    end if;
    v_total := v_total + 1;
  end loop;
  return v_total;
end;
$$;

revoke all on function escala.atribuir_nome_planilha_em_massa(text, uuid) from public;
grant execute on function escala.atribuir_nome_planilha_em_massa(text, uuid) to authenticated;
