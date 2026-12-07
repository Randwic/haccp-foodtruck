-- Lot 10 : journal du service, semaine relue, réglage du début de service, tableau des allergènes publié.

select tests.assert(public.haccp_known_record_type('service_day') and public.haccp_known_record_type('week_review'), 'types service_day et week_review connus');
select tests.assert(public.haccp_known_record_type('thermometer_check') and public.haccp_known_record_type('correction'), 'types existants toujours connus');
select tests.assert(not public.haccp_known_record_type('futur_type'), 'type inconnu toujours refusé');

-- Réglage par défaut et droits
select tests.assert((select service_assistant from public.settings where id = 1), 'réglage : début de service guidé activé par défaut');
select tests.assert_eq(tests.value_as('authenticated', tests.manager_uid(),
  'with u as (update public.settings set service_assistant = false where id = 1 returning 1) select count(*) from u'), '1', 'gérant désactive le début de service guidé');
select tests.assert_eq(tests.value_as('authenticated', tests.user_uid(),
  'with u as (update public.settings set service_assistant = false where id = 1 returning 1) select count(*) from u'), '0', 'non-gérant ne modifie pas le réglage');

-- Tableau des allergènes : publié par le gérant, lu par tous, une seule ligne
select tests.exec_as('authenticated', tests.manager_uid(),
  'insert into public.allergen_board (data) values (''{"groups":[]}''::jsonb)');
select tests.assert_eq((select count(*) from public.allergen_board)::int, 1, 'gérant publie le tableau');
select tests.assert_eq(tests.value_as('anon', null, 'select count(*) from public.allergen_board'), '1', 'client sans connexion lit le tableau publié');
select tests.throws('client sans connexion ne publie pas', 'anon', null, 'update public.allergen_board set data = ''{}''::jsonb', '%permission denied%');
select tests.assert_eq(tests.value_as('authenticated', tests.user_uid(),
  'with u as (update public.allergen_board set data = ''{"x":1}''::jsonb returning 1) select count(*) from u'), '0', 'non-gérant ne modifie pas le tableau');
select tests.throws('une seule ligne', 'postgres', null, 'insert into public.allergen_board (id, data) values (2, ''{}''::jsonb)', '%allergen_board_id_check%');
select tests.throws('données : un objet JSON', 'postgres', null, 'update public.allergen_board set data = ''[]''::jsonb', '%allergen_board_data_check%');
select tests.throws('client sans connexion : registre toujours fermé', 'anon', null, 'select count(*) from public.records', '%permission denied%');

-- Migration rejouable
update public.settings set service_assistant = false where id = 1;
\ir ../../migrations/20261207000100_lot10_service_bilan_qr.sql
select tests.assert(not (select service_assistant from public.settings where id = 1), 'migration rejouée : réglage du gérant conservé');
select tests.assert_eq((select count(*) from public.allergen_board)::int, 1, 'migration rejouée : tableau publié conservé');
