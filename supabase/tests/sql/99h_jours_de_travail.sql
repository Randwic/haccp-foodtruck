-- Jours de travail : colonne facultative, jours 1 à 7, réglable par le gérant seulement, migration rejouable.

select tests.assert((select service_days is null from public.settings where id = 1), 'par défaut : ouvert tous les jours');
select tests.throws('jour 8 refusé', 'postgres', null, 'update public.settings set service_days = array[4, 8] where id = 1', '%settings_service_days_valid%');
select tests.throws('liste vide refusée', 'postgres', null, 'update public.settings set service_days = array[]::smallint[] where id = 1', '%settings_service_days_valid%');
select tests.throws('jour vide refusé', 'postgres', null, 'update public.settings set service_days = array[4, null]::smallint[] where id = 1', '%settings_service_days_valid%');

select tests.assert_eq(tests.value_as('authenticated', tests.manager_uid(),
  'with u as (update public.settings set service_days = array[4, 5, 6] where id = 1 returning 1) select count(*) from u'), '1', 'gérant règle les jours de travail');
select tests.assert_eq(tests.value_as('authenticated', tests.user_uid(),
  'with u as (update public.settings set service_days = null where id = 1 returning 1) select count(*) from u'), '0', 'non-gérant ne modifie pas les jours de travail');
update public.settings set service_days = array[4, 5, 6] where id = 1;

\ir ../../migrations/20261224000100_jours_de_travail.sql
select tests.assert_eq((select service_days::text from public.settings where id = 1), '{4,5,6}', 'migration rejouée : jours du gérant conservés');
