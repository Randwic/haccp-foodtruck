-- Produit épuisé : nouveau type connu, les autres inchangés.
select tests.assert(public.haccp_known_record_type('label_used'), 'type label_used connu');
select tests.assert(public.haccp_known_record_type('label_printed') and public.haccp_known_record_type('week_review') and public.haccp_known_record_type('correction'), 'types existants toujours connus');
select tests.assert(not public.haccp_known_record_type('futur_type'), 'type inconnu toujours refusé');
