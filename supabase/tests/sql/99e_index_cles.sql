-- Index des clés étrangères (audit du 06/12/2026) : présents, et migration rejouable.

select tests.assert_eq((select count(*)::text from pg_indexes where schemaname = 'public'
  and indexname in ('alerts_equipment_idx', 'alerts_sensor_idx', 'devices_enrolled_by_idx', 'sensors_equipment_idx')), '4', 'les 4 index des clés étrangères existent');
\ir ../../migrations/20261206000100_index_cles_etrangeres.sql
select tests.assert_eq((select count(*)::text from pg_indexes where schemaname = 'public'
  and indexname in ('alerts_equipment_idx', 'alerts_sensor_idx', 'devices_enrolled_by_idx', 'sensors_equipment_idx')), '4', 'migration rejouée : toujours 4 index, sans erreur');
