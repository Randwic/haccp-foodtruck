-- =============================================================================
-- HACCP Food Truck — produit « épuisé » enregistré au registre (type label_used).
-- Avant : gardé seulement sur le téléphone, donc oublié après une réinstallation.
-- Migration idempotente. À appliquer AVANT de redéployer les fonctions.
-- =============================================================================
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
    'service_day', 'week_review', 'label_used'
  ]);
$$;
revoke all on function public.haccp_known_record_type(text) from public, anon;
grant execute on function public.haccp_known_record_type(text) to authenticated, service_role;
