# Database package — MFC-CE residency schedule

## Recommendation: Supabase (Postgres), not Google Drive

Use **Supabase/Postgres as the app database**. It gives you relational integrity
(allocations, capacities, requirements), row-level security for the
coordinator/resident permission model, auth for the coordinator area, and an
API the app can query. Google Drive is file storage: it cannot enforce
constraints, permissions per row, or concurrent edits safely. Keep Drive only
for backups/exports and for the externally referenced R1/R2 spreadsheets
themselves.

## Contents

- `schema.sql` — Postgres/Supabase schema: tables, enums, indexes, views
  (`v_slot_month_occupancy`, `v_unallocated`), RLS policies (public read for
  schedule data, coordinator-only writes, swap-request submission).
- `seed.sql` — starting data extracted read-only from the current four
  spreadsheets on 2026-12-13. Run after `schema.sql` (Supabase SQL editor or
  `psql`). Idempotent on unique keys.
- `csv/` — the same seed data as one CSV per table, for inspection or import
  into another tool.
- `build_seed.py` — the ETL that generated the seed from the spreadsheet
  extracts; re-run after refreshing the extracts to regenerate everything.
- `unresolved_allocations.csv` — general-schedule names that could not be
  matched safely to a resident (96 allocations, 28 distinct raw names:
  Tauá variants, R3/external residents, replacement annotations, ambiguous
  first names). These allocations are seeded with `resident_id = null` and the
  exact `raw_name` preserved; resolve them in the coordinator registry.
- `summary.json` — row counts.

## Seed contents (single unified database)

| Table | Rows | Source |
|---|---:|---|
| months | 25 | Mar/2025–Mar/2027 window |
| residents | 92 | Escala R1 (45) + Escala R2 (47); full names; no CPF/phone/birth date |
| spelling_aliases | 55 | Controle dictionary spelling variants -> canonical name/area/kind (only alias table; no services entity, no resident short-name aliases) |
| slots | 135 | Escala Geral offers (weekday/shift/location/preceptor/capacity) |
| slot_months | 1,620 | Slot × Mar/2026–Feb/2027; 225 closed (spreadsheet "X") |
| allocations | 855 | Who occupies which slot in which month |
| resident_months | 2,300 | Resident × month status (rotation/vacation/elective/PICS/…) with source cell text |
| requirements | 15 | Mandatory-rotation requirements from the Controle sheet |
| requirement_areas | 18 | Equivalence groups (e.g. Ortho or Rheumatology) |

Empty by design (app runtime): `profiles`, `swap_requests`, `saved_options`,
`audit_log`, `sync_state`.

Validation: foreign keys check out across all CSVs; December/2026 reproduces
the known figure of 33/92 residents without an allocation.

## Setup on Supabase

The plan allows two active projects, so this app does not get its own. It lives in a
dedicated `escala` schema inside an existing project (`ncbheiqtybxptfdtikut`, the
calendar project), so nothing is created in `public` and no table name can collide
with the host app.

1. Open the target project's SQL editor.
2. Run `schema.sql`, then `seed.sql`. Both set `search_path = escala, public`, so
   they always target the dedicated schema. To reset: `drop schema escala cascade;`
   and run them again.
3. Project Settings -> API -> **Exposed schemas**: add `escala`. Without this the
   Data API returns nothing for the new schema; the host app is unaffected.
4. Add to `.env.local`:
   ```
   NEXT_PUBLIC_ESCALA_SUPABASE_URL=https://ncbheiqtybxptfdtikut.supabase.co
   NEXT_PUBLIC_ESCALA_SUPABASE_KEY=<publishable key>
   ```
   Without both, the component falls back to `lib/escala/dados-demo.ts`.
5. Create coordinator user(s) in Auth; insert their `profiles` row with
   `role = 'coordinator'` (service role / SQL editor).

RLS restricts writes to coordinators and keeps schedule reads public. Moving the app
to its own project later is a one-schema dump/restore, because nothing depends on
`public`.

## Notes for the implementing agent

- Full resident names and full ambulatory names are canonical. There is no
  resident short-name alias table and no services entity: slots carry
  `service_name`/`area`/`kind` directly, and `spelling_aliases` is the only
  alias table (spelling variants -> canonical name/area/kind, for import/sync).
- Tauá variant (`residents.variant = 'taua'`): these R1/R2 residents work
  differently and may choose **multiple services in the same month** — do not
  enforce one allocation per resident-month for them; requirement counting
  credits each chosen service. Seeded Tauá residents: the 3 R1s with
  municipality Tauá, plus José Roberto Oliveira Braga (R2, inferred from
  'Roberto R2 Tauá' allocations — coordinator to confirm; 'Isla R2 Tauá'
  allocations remain unresolved).
- R3 (`cohort = 'R3'`): may be registered to occupy slots freely. Excluded
  from unallocated panels and requirement pendings; no monthly-status
  requirement.
- R1/R2 spreadsheets stay externally referenced: use `sync_state` to track
  per-cell last value/hash, write resident × month results back, and surface
  external edits as divergences instead of overwriting them.
- Requirement pendings are computed from `allocations` + `resident_months`
  joined through `slots.area` and `requirement_areas`; do not store them.

## Uso pelo componente

- O painel lê as tabelas acima quando `NEXT_PUBLIC_ESCALA_SUPABASE_URL` e
  `NEXT_PUBLIC_ESCALA_SUPABASE_KEY` estão definidas. Sem elas, cai no acervo
  de demonstração gerado a partir de `csv/`.
- Para regenerar o acervo de demonstração depois de atualizar os CSVs:
  `node scripts/gerar-dados-escala.js`.
- Escritas (alocação, troca, status, cadastro) continuam em memória até a fase
  de autenticação e mutações do Supabase. As policies de escrita já existem no
  schema, mas o componente ainda não envia mutações.
