-- Audit du 06/12/2026 : index sur les clés étrangères signalées par l'analyse de performance de Supabase.
-- Sans effet visible tant que la base est petite ; évite des lectures complètes quand alertes,
-- appareils et capteurs se multiplieront (après l'ouverture). Rejouable sans risque.
create index if not exists alerts_equipment_idx on public.alerts (equipment_id);
create index if not exists alerts_sensor_idx on public.alerts (sensor_id);
create index if not exists devices_enrolled_by_idx on public.devices (enrolled_by);
create index if not exists sensors_equipment_idx on public.sensors (equipment_id);
