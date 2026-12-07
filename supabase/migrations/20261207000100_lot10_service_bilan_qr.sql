-- =============================================================================
-- HACCP Food Truck — lot 10 (demandé par Cédric le 07/12/2026)
--  1. Deux nouveaux types d'enregistrement (miroir de RecordType, shared/types.ts) :
--     `service_day` (journal du service : lieu, plats servis) et `week_review`
--     (« semaine relue » par le gérant). Contenu validé par les Edge Functions.
--  2. Réglage settings.service_assistant : boutons « Je commence / Je termine
--     mon service » sur l'accueil (activés par défaut).
--  3. Table allergen_board : le tableau des allergènes PUBLIÉ par le gérant,
--     lisible sans connexion par les clients (QR code sur le comptoir).
--     Seule exception au principe « anon : aucun accès » : une seule ligne,
--     information destinée au public (plats et allergènes), rien d'autre.
--  Migration idempotente (rejouable). À appliquer AVANT de redéployer les
--  fonctions (sync-push accepte les nouveaux types, sync-pull lit le réglage).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Types connus (même liste qu'avant + service_day, week_review)
-- ---------------------------------------------------------------------------
create or replace function public.haccp_known_record_type(p text)
returns boolean
language sql
immutable
parallel safe
set search_path = pg_catalog
as $$
  select p = any (array[
    'system_test', 'temperature_check', 'cooling', 'reheating', 'hot_holding',
    'cooking_check', 'thawing', 'oil_check', 'oil_change', 'reception',
    'label_printed', 'waste', 'cleaning_done', 'checklist_done',
    'corrective_action', 'alert_ack', 'correction', 'thermometer_check',
    'service_day', 'week_review'
  ]);
$$;
revoke all on function public.haccp_known_record_type(text) from public, anon;
grant execute on function public.haccp_known_record_type(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Réglage : début / fin de service guidés
-- ---------------------------------------------------------------------------
alter table public.settings
  add column if not exists service_assistant boolean not null default true;
comment on column public.settings.service_assistant is
  'Boutons « Je commence / Je termine mon service » sur l''accueil (liste à cocher). Défaut : activés.';

-- ---------------------------------------------------------------------------
-- 3. Tableau des allergènes publié (QR code)
-- ---------------------------------------------------------------------------
create table if not exists public.allergen_board (
  id smallint primary key default 1 check (id = 1),
  -- { groups: [{ title, rows: [{ name, allergens[], traces[] }] }], updated_label, establishment_name }
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 65536),
  published_at timestamptz not null default now(),
  published_by uuid null
);
comment on table public.allergen_board is
  'Tableau des allergènes publié par le gérant (une ligne), lu sans connexion par la page publique /allergenes.';

revoke all on public.allergen_board from public, anon, authenticated, service_role;
grant select on public.allergen_board to anon, authenticated, service_role;
grant insert, update on public.allergen_board to authenticated;

alter table public.allergen_board enable row level security;
drop policy if exists public_read on public.allergen_board;
create policy public_read on public.allergen_board for select to anon, authenticated using (true);
drop policy if exists manager_insert on public.allergen_board;
create policy manager_insert on public.allergen_board for insert to authenticated with check (public.is_manager());
drop policy if exists manager_update on public.allergen_board;
create policy manager_update on public.allergen_board for update to authenticated using (public.is_manager()) with check (public.is_manager());
