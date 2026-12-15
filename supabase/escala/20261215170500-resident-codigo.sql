-- Short 5-digit resident code for URLs (?r=25084), unique, auto-generated on insert.
alter table escala.residents add column if not exists codigo text;
with ordenados as (select id, row_number() over (order by md5(id::text)) as n from escala.residents where codigo is null)
update escala.residents r set codigo = lpad((10000 + ((o.n * 7919) % 90000))::text, 5, '0') from ordenados o where r.id = o.id;
create unique index if not exists residents_codigo_key on escala.residents (codigo);
create or replace function escala.gerar_codigo_residente() returns trigger language plpgsql as $$
declare candidato text;
begin
  if new.codigo is null then
    loop
      candidato := lpad((10000 + floor(random() * 90000))::int::text, 5, '0');
      exit when not exists (select 1 from escala.residents where codigo = candidato);
    end loop;
    new.codigo := candidato;
  end if;
  return new;
end $$;
drop trigger if exists residents_codigo_trigger on escala.residents;
create trigger residents_codigo_trigger before insert on escala.residents for each row execute function escala.gerar_codigo_residente();
