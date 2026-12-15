-- Subserviços no catálogo + obrigatoriedade por serviço/subserviço.
-- Permite marcar um serviço como obrigatório/opcional e criar subserviços
-- (ex.: Endocrinologia -> DM1/Gestação...) com marcação própria.
alter table escala.services add column if not exists parent_id uuid references escala.services(id) on delete set null;
alter table escala.services add column if not exists mandatory boolean;
alter table escala.services add column if not exists counts_for_requirement boolean not null default true;

-- Vincula subserviços pelo padrão de nome "Serviço - ...".
update escala.services s
set parent_id = p.id
from escala.services p
where s.parent_id is null
  and p.parent_id is null
  and s.id <> p.id
  and (
    (s.name like p.name || ' - %')
    or (p.name = 'Hanseníase' and s.name = 'Prevenção de Incapacidades em Hanseníase')
  );

-- Obrigatórios padrão (12 ambulatórios obrigatórios da regra).
update escala.services
set mandatory = true
where parent_id is null
  and name in (
    'Cardiologia','Dermatologia','Dor Crônica','Endocrinologia','Geriatria','Ginecologia','Hanseníase',
    'Ortopedia','Reumatologia','Regulação','Telessaúde','Saúde Mental AD','Saúde Mental Geral','Psiquiatria','Saúde Mental Infantil'
  );

-- Subserviços começam como opcionais (ajustável na UI).
update escala.services
set mandatory = false
where parent_id is not null and mandatory is null;
