# Escala schema

Supabase is the source of truth for the escala schedule. Schedule records are
read by the app from the `escala` schema and are not checked into this
repository. Do not add spreadsheet downloads, row exports, reconciliation
snapshots, or seed dumps here.

## Database files

- `schema.sql` defines the tables, views, indexes, and row-level security.
- `migrations/` contains incremental database changes.

Apply the schema and migrations through the Supabase SQL editor or the
project's established migration workflow. For another environment, copy data
between Supabase projects using Supabase's database tooling; do not commit a
database dump.

The app reads from the `escala` schema using
`NEXT_PUBLIC_ESCALA_SUPABASE_URL` and `NEXT_PUBLIC_ESCALA_SUPABASE_KEY`.
Ensure `escala` is included in the project's exposed schemas and that its read
policies permit the intended users to query schedule data.
