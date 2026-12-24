-- =============================================================================
-- HACCP Food Truck — jours de travail (demandés par Cédric le 24/12/2026)
--  settings.service_days : jours travaillés, 1 = lundi … 7 = dimanche. Les autres jours,
--  l'app et le moteur d'alertes n'attendent qu'un relevé des frigos (la première heure de
--  daily_check_times), sans nettoyage ni checklists.
--  NULL = ouvert tous les jours (comportement d'avant). Le registre n'est pas concerné.
--  Migration idempotente (rejouable). À appliquer AVANT de redéployer les fonctions
--  (sync-pull et alerts-evaluate lisent la nouvelle colonne).
-- =============================================================================
alter table public.settings
  add column if not exists service_days smallint[] null;
do $$ begin
  alter table public.settings add constraint settings_service_days_valid
    check (service_days is null or (
      cardinality(service_days) between 1 and 7
      and array_position(service_days, null) is null
      and service_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
    ));
exception when duplicate_object then null; end $$;
comment on column public.settings.service_days is
  'Jours travaillés (1 = lundi … 7 = dimanche). Autres jours : un seul relevé des frigos, sans nettoyage ni checklists. NULL = tous les jours.';
