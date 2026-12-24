# État du projet — HACCP Space Diner (au 18/11/2026)

> **À lire en premier par toute nouvelle session.** Ce fichier remplace l'historique de la conversation d'origine.
> Propriétaire : Cédric (food truck « Space Diner », remorque, services jeudi–samedi 18 h 30–21 h, prépa 16 h–18 h 30).
> Il travaille seul (aide ponctuelle de son épouse). Il va lui-même chercher sa marchandise (Metro). Langue : **français**, utilisateur non développeur : expliquer simplement.

## 0 vicies. Jours de travail (24/12/2026), branche `claude/project-thread-idkyup`
- Accord de Cédric (« Ok corrige tout ce qui doit être corrigé », carte « Seulement les frigos »).
- Réglage `settings.service_days` (1 = lundi … 7 = dimanche, NULL = tous les jours), à cocher dans Gestion › Réglages › Mon food truck. Règles dans `shared/serviceDays.ts`, communes à l'app et au moteur d'alertes.
- **Jour fermé** : un seul relevé attendu (la première heure de `daily_check_times`), ni nettoyage ni checklists (« Jour fermé »). Les jours fermés ne comptent pas comme des oublis ; une échéance hebdomadaire ou mensuelle qui tombe un jour fermé passe au jour de travail suivant. Saisies toujours possibles. Bilan du mois et PMS suivent la même règle.
- Marché exceptionnel un jour fermé : l'app ne réclame pas le 2e relevé ni le nettoyage ; « Je commence / Je termine mon service » donne la liste complète.
- **Mise en ligne (ordre)** : migration `20261224000100_jours_de_travail.sql` SEULE (pas le seed), puis `deploy-supabase.sh … functions`, puis fusion, puis `service_days = {4,5,6}` (jeudi à samedi).
- Plan de nettoyage : les 6 tâches d'exemple en double (501, 502, 505, 507, 508, 510) désactivées sur le serveur le 24/12 ; 14 tâches actives, rien d'effacé.
- **Durées après ouverture** : liste validée par Cédric (« Ok », 24/12), 13 produits écrits sur le serveur et dans `space_diner_v43.sql` (24 h à 3 jours) ; les autres restent « selon l'étiquette ».

## 0 novodecies. Revue complète (24/12/2026), branche `claude/project-thread-idkyup`
- **Saisie perdue au verrouillage** (reproduit) : après 5 min sans toucher l'écran, l'app revenait à l'accueil et la saisie en cours était perdue. `AppShell` garde maintenant l'écran caché sous le verrou (`held`) pour la même personne ; une autre personne, le bouton Verrouiller et les espaces du gérant (`MANAGER_VIEWS`) repartent de l'accueil, comme avant.
- **Achat en cours gardé sur l'appareil** (`reception/receptionDraft.ts`, localStorage, 3 jours, une clé par personne, clé à part en démo) : « Reprendre l'achat en cours » si l'iPhone a fermé l'app. Le produit en train d'être tapé n'est gardé qu'une fois validé.
- « À faire maintenant » reprend les relevés de température à faire (il n'y avait que la tuile).
- « Test d'enregistrement » : types de saisies en français. Version affichée en bas de l'Aide (PR n°20 reprise).
- **Constats à traiter avant mars 2027, accord de Cédric demandé** : (1) pas de jours d'ouverture : relevés, nettoyages quotidiens et checklists attendus 7 j/7 ; simulé avec ses réglages, 3 enceintes non relevées = 288 notifications par jour de fermeture tant que « Vu » n'est pas touché ; (2) plan de nettoyage réel en double (tâches du seed du 15/11 + tâches Space Diner du 17/11).
- App seulement : ni migration ni fonction Supabase.

## 0 octodecies. Entrée du code plus rapide (23/12/2026), branche `claude/project-thread-r8he8g`
- Cédric : « la réaction quand je tape mon code est super longue ». Mesuré dans Chromium (iPhone simulé, processeur ralenti 6×) : ~20 ms par chiffre, ~40 ms de calcul du code, ~0,2 s jusqu'à l'accueil. Pas mesuré sur son iPhone. Le calcul n'est donc pas en cause ici ; après le 6e chiffre, l'app attendait la touche ✓ sans rien dire.
- `PinPad` : `autoSubmit` (écran de verrouillage) valide seul au 6e chiffre (les codes gérant ont toujours 6 chiffres ; codes de 4 ou 5 chiffres : ✓) ; au doigt, chiffre pris dès l'appui (pointerdown), validation au lever du doigt pour ne pas toucher l'accueil.
- « Vérification… » pendant le calcul ; écran resserré sur téléphone (pavé entier visible même en 375×667) ; `unlock` n'écrit plus dans la base quand il n'y a aucun échec à effacer.
- PBKDF2 (210 000 tours) et blocage après 5 essais inchangés. App seulement : pas de migration ni de fonction.

## 0 septdecies. iPhone : en-tête, accueil, « Épuisé » (23/12/2026), branche `claude/project-thread-7ndst6`
- Cédric n'a qu'un iPhone : penser les écrans d'abord pour lui.
- **En-tête** sur une ligne (72 px au lieu de 208) ; synchro en icône, avec le nombre en attente ou « Erreur ».
- **Accueil** : bloc « À faire maintenant » (lots en cours, checklists, DLC, nettoyage, huiles, thermomètres, documents), puis registres et outils en liste compacte sur téléphone (`TileGroup`).
- **« Épuisé »** : nouveau type `label_used` (`label_id`) au registre ; avant, seulement dans localStorage (ancienne liste encore lue).
- **Refus du jeton (401/403)** : la synchro s'arrêtait pour toujours, même si le refus était passager. Elle est réessayée à l'ouverture de l'app et par « Synchroniser maintenant ».
- **Lecture des étiquettes sans réseau** : les 5 fichiers du moteur (≈ 30 Mo) sont téléchargés 10 s après le premier déverrouillage (`cacheLabelReaderOffline`).
- **Vitesse** : `buildLabels` sans recherche en boucle dans les pertes ; une seule relecture des étiquettes par synchro. Démo et serveur simulé sortis du démarrage (`src/demoApp.ts`).
- **Mise en ligne (ordre)** : migration `20261223000100_produit_epuise.sql` SEULE (pas le seed), puis `deploy-supabase.sh … functions`, puis fusion.

## 0 sexdecies. Partage des saisies entre appareils (22/12/2026), branche `claude/project-thread-7ndst6`
- Demande de Cédric : un achat noté sur l'iPhone doit être proposé sur l'iPad.
- **Serveur** : `sync-pull?records=1` renvoie, page par page (500), les saisies des AUTRES appareils (hors quarantaine, 3 ans + 32 jours). Une ancienne app ne l'appelle pas ; une nouvelle app avec un ancien serveur continue comme avant.
- **App** : base locale v6, table `shared_records` à part du registre (jamais renvoyée, hors chaîne). `listRecords()` réunit les deux ; `ownOnly: true` pour la vérification de la chaîne. Consultable hors connexion.
- `buildEntries` suit les liens des corrections même si l'horloge d'un autre appareil retarde.
- Pas partagé : « Épuisé » (étiquettes) reste propre à chaque appareil ; les photos prises sur un autre appareil ne sont visibles que dans Documents, gérant connecté.
- **Mise en ligne** : `bash scripts/deploy-supabase.sh tnikuszcrmsmlictktsj functions`, puis fusion. Pas de migration.

## 0 quindecies. Relecture du 22/12/2026, branche `claude/project-thread-7ndst6`
- Étiquettes à longue date : une étiquette imprimée depuis plus de 32 jours n'était plus surveillée. Elle l'est maintenant jusqu'à 32 jours après sa date limite (`useLabelData.ts` relit étiquettes, pertes et corrections sur 3 ans).
- Fiche reconnue d'après un libellé libre (`productForName`) : un achat « Moutarde au miel » prenait la fiche « Miel » (sans allergène). En cas de doute, plus de fiche choisie d'office : l'équipier la choisit.
- Dossier de contrôle, rappel de lot et historique : DDM écrite « DDM », plus « DLC ».
- Moteur d'alertes : les saisies marquées « test » n'ouvrent plus d'alerte. **Fonctions Supabase à redéployer** (ordre sans importance, pas de migration).
- Constats non traités : (partage entre appareils : traité, voir 0 sexdecies) après un nouvel enrôlement, les saisies non envoyées de l'ancien enrôlement restent sur l'appareil et ne sont pas comptées en attente (`pushAll`).

## 0 quattuordecies. Lot 10 : journal, début/fin de service, bilan, QR allergènes (07/12/2026), branche `claude/project-thread-rb2ehv`
- Demande de Cédric (comparaison avec Traqfood, Octopus, ePackPro) : idées 1 à 5 retenues + « je viens d'entrer dans mon camion, voici ce qu'il y a à faire, avec des cases ».
- **Liens entre onglets** (vérifiés) : refroidissement, remise en T°, maintien, cuisson et décongélation ne proposaient que les saisies récentes + des noms écrits en dur → `catalogNamesFor()` (`processes/thresholds.ts`) passe les recettes/produits de Gestion au `ProductField` (« Choisir dans mes produits ») ; Produits jetés propose aussi les recettes (`ReceptionData.recipeNames`) ; Étiquettes › Préparation maison signale les préparations sans durée (avant : invisibles).
- **Contrat** : types `service_day` (`ServiceDayPayload` : service_date, location, dishes[], covers?, comment?) et `week_review` (`WeekReviewPayload` : week_start = lundi, issues, comment?) ; `Settings.service_assistant?` (défaut true).
- **App** : `features/service/` (Journal du service, tuile d'accueil ; `steps.ts` + `ServiceRunScreen` = « Je commence / Je termine mon service », cases cochées d'après les saisies du jour ; le retour d'un écran ouvert depuis la liste y ramène, `AppShell.returnTo`) ; `features/review/` (onglet « Bilan du mois » dans Documents & contrôle, bouton « Marquer comme relue » par semaine) ; journal et relectures dans le mode Contrôle (modules `service`, `reviews`) ; `labels/AllergenQrPanel.tsx` + `board.ts` + page publique `/allergenes` (`PublicAllergenPage`, rendue par main.tsx sans core ni service worker ; `?demo` = menu de démo) ; QR par `uqr` ; réglage dans Gestion › Réglages. Démo : `?journal=demo`.
- **Base** : migration `20261207000100_lot10_service_bilan_qr.sql` (types connus, `settings.service_assistant`, table `allergen_board` une ligne : lecture anon/authenticated, écriture gérant) ; test `99f`. 915 assertions SQL, 889 vitest OK, build OK.
- **Alertes e-mail** : déjà codées (`_shared/email.ts`, Resend) ; à activer avant l'ouverture : compte Resend gratuit, secrets `RESEND_API_KEY` + `ALERT_EMAIL_TO`, `settings.email_alerts = true`. SMS : payant, non fait.
- **Mise en ligne (ordre)** : 1) `bash scripts/deploy-supabase.sh tnikuszcrmsmlictktsj db` (migration ; l'app lit `service_assistant` et `allergen_board`) ; 2) `… functions` (sync-push accepte les nouveaux types, sync-pull envoie le réglage) ; 3) fusion de la PR. Puis : Tableau des allergènes › Publier, imprimer le QR code.
- Guide PDF : chapitre 21 (nouveautés), aide-mémoire = ch. 22 ; timeline (`help/timeline.ts`) mise à jour.

## 0 terdecies. Nouvelle charte « noir » (06/12/2026 ~20 h UTC), branche `claude/project-thread-967h5d`
- Cédric : « Space Diner a changé de couleur ». Source : visuels réseaux de décembre (Drive, `SpaceDiner-*-noir`, 01-02/12) = fond **noir #000000** au lieu du bleu nuit #0A0E1F ; rose, cyan, jaune, blanc chrome inchangés.
- Fait : jetons clair/sombre neutres (`ui/theme.css`), logo (`ui/brand.tsx`), icônes PWA régénérées, barre d'état et manifeste, affiche allergènes (écran + PDF), bandeau des rapports PDF. Contrastes AA revérifiés (docs/ui.md). Étiquettes imprimées : déjà noir sur blanc, rien à changer. Guide PDF : captures encore en bleu nuit, à refaire si Cédric le veut.
- Mise en ligne : attendre l'accord de Cédric (aucune fonction Supabase à redéployer).

## 0 duodecies. Suite de l'audit (06/12/2026 ~19 h UTC), branche `claude/project-thread-dg5yd5` (PR n°29)
- PR n°27 et n°28 fusionnées ; Auth en ligne corrigé (inscription fermée, mot de passe ≥ 12, site_url = adresse de l'app, uri_allow_list = adresse/**).
- PR n°29 : « Mot de passe oublié ? » (ForgotPassword sur ManagerLoginScreen + ManagerReauth ; lien e-mail → `readRecoveryLink(location.hash)` lu dans main.tsx avant createApp → PasswordResetScreen), noms accessibles alignés sur le texte (Mesurer, Changer l'huile, checklists), Gestion/Documents/test système en `lazy()` (index 1,35 Mo → 1,07 Mo), migration `20261206000100_index_cles_etrangeres.sql` (4 index).
- Mise en ligne PR n°29 : appliquer SEULEMENT la nouvelle migration (pas le seed) + modèle d'e-mail « récupération » en français, puis fusion. E-mail Supabase par défaut : envoi limité (2/h) et seulement vers les adresses de l'équipe du projet Supabase.
- Restauration de secours : dépôt haccp-sauvegardes, `RESTAURER.md` + `scripts/restauration.py` (PR sauvegardes n°2), essai du 06/12 : 21 tables identiques.

## 0 undecies. Audit complet (06/12/2026 ~18 h UTC), branche `claude/project-thread-dg5yd5` (PR n°27)
- Résultat : 866 tests vitest + 898 assertions SQL OK, types OK, npm audit 0, axe (21 écrans iPad/iPhone, clair/sombre) : seul « label-content-name-mismatch » (faible).
- PR n°27 : `app/public/_headers` (en-têtes de sécurité Cloudflare) + `.github/workflows/tests.yml` (tests à chaque PR). Pas de migration ni de fonction à redéployer.
- Serveur (Auth) à corriger avec l'accord de Cédric : `disable_signup` est à false en ligne (config.toml dit false), `password_min_length` 6 (app : 12), `site_url` = http://localhost:3000. Toute la RLS exige is_manager() : un compte inscrit ne voit rien.
- À proposer : « Mot de passe oublié » côté gérant (absent), 4 index de clés étrangères (alerts, devices, sensors), chargement différé de l'espace Gestion.

## 0 decies. Aide dans l'app + guide à jour (18/11/2026 ~19 h UTC), branche `claude/project-thread-cn75ab`
Cédric ne trouvait pas d'aide dans l'app (il n'y en avait pas : le guide PDF n'existait que sur la branche `p781co`, non fusionnée).
- **App** : bouton « Aide » (point d'interrogation) dans l'en-tête, à côté de Verrouiller (libellé visible à partir de 1024 px), + tuile « Aide et guide » dans les Outils. Écran `features/help/` : « Ce que l'application fait toute seule » + timeline repliable (avant l'ouverture / chaque jour de service / courses / semaine / mois / au besoin), reprend `settings.opening_date`, `thermometer_check_days`, `thermometer_tolerance_c`. Lien « Guide complet (PDF) » → `app/public/guide/…pdf` (exclu du `navigateFallback`, mis en cache `haccp-guide` à la 1re ouverture, pas dans le précache).
- **Guide** : `docs/guide/guide.html` → PDF A4 29 pages, 21 chapitres : ch. 4 timeline, ch. 5 alertes + pause « Pas encore ouvert », ch. 8 thermomètres, ch. 10 « Produits reçus aux Achats » et durée après ouverture (règle 3 j « à consommer rapidement »), ch. 17 sauvegarde chaque nuit, mise à jour vérifiée à chaque ouverture. Captures prises en `?demo=` avec les noms remplacés (script hors dépôt). **Régénérer** : Playwright `page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true })` puis **copier le PDF dans `app/public/guide/`** et dans les fichiers du projet (`guide/`).
- **Si un écran ou un horaire change** : mettre à jour `features/help/timeline.ts` ET `docs/guide/guide.html` (même contenu).
- Mise en ligne : fusion de la PR seulement (aucune fonction Supabase ni SQL).

## 0 nonies. Vérification des thermomètres (18/11/2026 ~17 h 30 UTC), branche `claude/project-thread-qtbcup` (lot 9)
Manque HACCP repéré à l'état des lieux : aucun enregistrement de la vérification des sondes.
- **Contrat** : nouveau type `thermometer_check` (`shared/types.ts`, `payloads.ts` `ThermometerCheckPayload`, `validation.ts`) : nom du thermomètre (texte libre, 1..40, pas un équipement), méthode `ice_water` (référence 0 °C imposée) | `boiling_water` | `reference`, `reference_c`, `measured_c`, `tolerance_c` (écart admis enregistré avec la mesure), `in_range` **revérifié** par le validateur (`isThermometerInRange`, au dixième), commentaire facultatif.
- **Réglages** (`settings.thermometer_tolerance_c` défaut 1 °C, 0,1..2 ; `thermometer_check_days` défaut 30, 1..365) : Gestion › Réglages, sync-pull, PMS. **Valeurs par défaut à valider par Cédric.**
- **App** : `features/thermometer/` (écran Thermomètres : carte par sonde avec échéance, saisie au pavé, action corrective obligatoire hors tolérance « Thermomètre réglé » → revérification / « remplacé » / autre, historique avec corrections), tuile d'accueil, rubrique « Vérification des thermomètres » du mode Contrôle (PDF/CSV), ligne « Thermomètres (PRP) » du PMS, démo `&thermometres=demo|alerte`.
- Migration `20261118000200_lot9_thermometre.sql` (type connu + 2 colonnes) ; test SQL `99c`. Tests : 818 vitest + 10, SQL 893 assertions, `deno check` OK, build OK.
- **Mise en ligne, dans cet ordre** : 1) `bash scripts/deploy-supabase.sh tnikuszcrmsmlictktsj db` (migration) ; 2) `… functions` (sync-push accepte le nouveau type, sync-pull lit les colonnes : il échouerait si la migration n'est pas faite) ; 3) fusion de la PR.
## 0 nonies. « Pas encore ouvert » (18/11/2026 ~18 h UTC), branche `claude/project-thread-my7oj3`
- Demande de Cédric : le food truck ouvre en **mars 2027**, pas d'alertes d'ici là. Réglage Gestion › Réglages « Pas encore ouvert » + date (`settings.opening_date`, migration `20261118000300_date_ouverture.sql`, `shared/opening.ts`).
- Avant la date : `alerts-evaluate` en pause (résout les alertes ouvertes, n'en ouvre aucune, aucune notification) ; à l'ouverture, aucun créneau d'avant le jour d'ouverture n'est compté. Écran Aujourd'hui : bandeau, bloc Alertes masqué, tuiles Températures / Nettoyage / Thermomètres « Rappels en pause jusqu'au … », rappels de checklists masqués. Registre non touché (saisies d'essai possibles). Démo : `?demo=unlocked&ouverture=2027-03-01`.
- **Mise en ligne (ordre)** : `bash scripts/deploy-supabase.sh tnikuszcrmsmlictktsj db` (migration), puis `… functions` (sync-pull, alerts-evaluate), puis fusion de la PR. Puis régler la date (Gestion › Réglages) ou `update public.settings set opening_date = '2027-03-01' where id = 1` avec l'accord de Cédric.

## 0 octies. Alertes sur l'iPad (18/11/2026 ~17 h 30 UTC), branche `claude/project-thread-my7oj3`
- **Fait (app seulement, aucun changement serveur)** : le core garde les alertes reçues par sync-pull (base locale v5, table `alerts`, `since` remis à zéro à la mise à jour) ; `listAlerts()`, `getPushPublicKey()`, `subscribePush()` (facultatifs dans `CoreApi`). Écran Aujourd'hui : bloc « Alertes » (`features/alerts/`) avec « Vu » (record `alert_ack`), « Tout marquer comme vu », « Ouvrir » (Températures / procédé). Notification système quand l'app est ouverte, et **Web Push app fermée** : bouton « Activer les notifications » → `push-config` + `push-subscribe` ; le service worker charge `public/push-sw.js` (workbox `importScripts`). iPad : seulement app installée sur l'écran d'accueil (iOS 16.4+).
- Démo : `?demo=unlocked&alertes=demo`. Tests : `src/core/alerts.test.ts`, `src/features/alerts/AlertsPanel.test.tsx`.
- **Mise en ligne** : fusion de la PR seulement (fonctions et secrets VAPID déjà en place). Après : sur l'iPad, ouvrir l'app installée, Aujourd'hui › « Activer les notifications », vérifier que les 6 alertes « relevé en retard » apparaissent.

## 0 septies. Frites + fusion RGPD (18/11/2026 ~07 h UTC), branche `claude/project-thread-slew47` (PR n°9)
- **Frites** : Cédric confirme la friteuse d'appoint séparée pour les nuggets → plus de trace de gluten propre aux 4 plats de frites (`space_diner_v43.sql`, démo, textes du tableau des allergènes et du PMS). Frites Roswell : ○ gluten venant de la **sauce cheddar (achetée)** (supposé). **Serveur pas encore modifié** (accord requis) : `update public.recipes set may_contain = array_remove(may_contain,'gluten') where id in ('5d000000-0000-4000-8000-000000000710','…711','…712','…713')`, ou Gestion › Recettes.
- **RGPD** : deux fils l'avaient fait en parallèle. Gardée : la version de la branche `claude/project-thread-i0ninf` (PR n°10 fermée, voir sa section) — plus complète (date de départ, note remise, nom retiré du journal d'audit, effacement automatique nocturne, copie PDF). Ma version (onglet Documents › RGPD, export CSV) a été retirée pour éviter les doublons.
- Tests SQL lançables dans la session (`bash supabase/tests/run.sh`, PostgreSQL 16 installé).
- **Mise en ligne** : `bash scripts/deploy-supabase.sh tnikuszcrmsmlictktsj db` (migration lot 8), puis fusion de la PR n°9.

## 0 sexies. Petits bugs d'affichage (18/11/2026 ~06 h UTC), branche `claude/project-thread-slew47`
Signalé par Cédric (capture iPhone) : dans Recettes › Modifier, le panneau « Allergènes calculés » (collant en bas, 30 % de l'écran) cachait la liste des ingrédients.
- `ComputedAllergens` (`RecipeSection.tsx`) : bandeau collant d'**une ligne** (résumé « Gluten, Œufs… · traces : … ») + bouton « Détail » qui déplie la liste d'origine (max 45 % de l'écran, « Réduire » reste visible). Le détail reste dans le DOM (`hidden`), les tests le lisent toujours.
- Lignes « Aujourd'hui / Terminées aujourd'hui » (cuisson, décongélation, refroidissement, étiquettes, refus d'achat, contrôle, documents, rappel, accueil, checklist) : le texte avait une largeur nulle sur téléphone (« Chili / con / carne » un mot par ligne). Ajout de `basis-48` : la pastille passe à la ligne en dessous.
- Champ produit sans catalogue : exemple « chili, bolognaise » remplacé par « Nom du produit ».
- Audit fait sur iPhone (390 px, clair et sombre, mode démo) : tous les écrans d'accueil, Gestion (8 onglets + fenêtres Modifier), formulaires de saisie. Aucun débordement horizontal, aucune erreur dans la console. `tsc` OK, 799 tests OK, `deno check` OK, build OK. `oxlint` : 0 erreur, 53 avertissements de style React (pas de bug).
- Mise en ligne : seulement l'app (fusion de la PR), aucune fonction Supabase ni SQL.
## 0 sexies. RGPD de l'équipe (18/11/2026 ~06 h UTC), branche `claude/project-thread-i0ninf`
- Migration `20261118000100_lot8_rgpd.sql` : `staff.deactivated_at` (trigger), `privacy_notice_on`, `forgotten_at` ; `staff_forget(id)` (gérant, équipier désactivé seulement) = pseudonyme « Ancien équipier n° N », PIN inutilisable, nom retiré de `audit_log` (seule exception à l'insertion seule, testée) ; `forget_former_staff()` chaque nuit 03:37 UTC (désactivé > 30 j et plus aucune saisie conservée). Tests SQL `99b` (879 assertions au total, OK).
- App : Gestion › Équipe › encart « Données personnelles (RGPD) » (note d'information PDF, registre des traitements PDF) + bouton « Données personnelles » par personne (note à son nom, « remise aujourd'hui », copie PDF de ses données, effacement). `features/privacy/`.
- Réparé au passage : `space_diner_v43.sql` mettait 24 (durée pain décongelé) dans `cook_min_c` → test 96c en échec.
- **Mise en ligne** : d'abord `deploy-supabase.sh … db` (la migration ; l'app lit les nouvelles colonnes), puis fusion. Aucune fonction Edge modifiée.
- Reste à faire : rotation des sauvegardes (l'historique Git de haccp-sauvegardes garde tout), retrait des documents d'un ancien salarié, lien « Vos données » sur l'écran de verrouillage.

## 0 bis. Lecture d'étiquette fiable (18/11/2026 ~05 h UTC), branche `claude/project-thread-ks86le`
Cédric : « Rien de lisible » sur de vraies étiquettes bien lisibles (DLC/lot en **jet d'encre à points**, en **relief** sur couvercle, photo **de côté**). Tesseract ne lit pas ça. **Exigence de Cédric : lecture sur l'iPad, sans abonnement, sans Internet, sans option à choisir** (lecture par Claude/serveur refusée).
- **Moteur principal** : `scan/paddle.ts` = modèles PaddleOCR PP-OCRv4 (détection + lecture, paquet `@gutenye/ocr-models`) exécutés par `onnxruntime-web` (wasm, 1 thread hors crossOriginIsolated). Fichiers servis sous `/ocr/ort/` et `/ocr/paddle/` (≈ 30 Mo, plugin `ocrAssets`, cache `haccp-ocr` à la 1re utilisation, préchargés à l'ouverture de la saisie). Photo lue droite, puis tournée de 90° et 270° si aucune date trouvée.
- **Secours** : Tesseract en plusieurs passages (`prepare.ts` éclairage/points, `vote.ts`), seulement si le moteur principal ne trouve rien ou n'est pas chargé.
- `parseLabel.ts` : dates « 27 11 26 », « 27.1126 07:31 », « J0712 », 0 lu 8, mots-clés collés, lot sans mot-clé à côté de la date.
- Résultat sur les 3 photos réelles de Cédric (Chromium) : DLC trouvée sur les 3, lot exact sur 1, lot à 1 lettre près sur 1 (« NC… » pour « MG… », points), pas de lot sur le pot de fromage blanc (normal). 1 à 4 s par photo sur PC.
- Message « pas encore prêt » distinct si le moteur n'a jamais été téléchargé (1re utilisation hors-ligne).
- **Mise en ligne** : seulement l'app (fusion de la PR → Cloudflare), aucune fonction Supabase ni SQL. À vérifier sur l'iPad après fusion : temps de lecture et mémoire.

## 0. Dernière session (18/11/2026 nuit) : lot 3 bis « Achats » + corrections techniques

## 0 quinquies. 18/11/2026 (~04 h 15 UTC) : PMS, suite des remarques de Cédric
- « Chutney d'oignons au bacon » **désactivé** (chutney et bacon séparés, posés directement dans le Supernova) ; Supernova reprend les deux produits (allergènes inchangés). Serveur + `space_diner_v43.sql` + test `96c` (7 préparations). Test SQL non relancé (pas de base locale dans la session).
- Checklist Fermeture (serveur + v43) : flacons gardés s'ils sont restés en saladette froide (jetés à la DLC du bac), sinon jetés ; « restes » sans le mélange chutney-bacon. Libellés ≤ 120 caractères (contrainte SQL).
- PDF du PMS : colonne « Après ouverture » = « Selon l'étiquette » si pas de durée, « 4 jours après achat » pour le pain ; annexe 2 : préparation ambiante ≤ 6 h = « Au chaud (bain-marie) ».

## 0 quater. 18/11/2026 (~04 h UTC) : « Marquer comme saisie de test » (demandé par Cédric)
- Registre append-only conservé : une **correction** `{ reason, replacement: valeur en vigueur, test: true }` marque la saisie. `shared/testMarks.ts` (`testMarkedRoots`, `withoutTestMarked`, `chainHead`) ; `buildEntries` et `buildReadings` écartent la saisie, sa chaîne et ses actions correctives ; le dossier de contrôle les compte avec les essais (`report.tests`, `report.testEntries`, note dans le PDF).
- Bouton « Marquer comme saisie de test » sur chaque ligne du mode Contrôle (sauf lots chronométrés refroidissement / remise en T° / décongélation), avec motif.
- Contrat : champ optionnel `test` (booléen) de la correction (`shared/validation.ts`) → **redéployer les fonctions Supabase AVANT de mettre l'app en ligne** (sinon le serveur refuse ces corrections : quarantaine).
- Saisies test de Cédric : les 3 de l'« Ordinateur » du 15/11 vers 17 h 41 (checklist nuisibles, contrôle d'huile 12 %, test d'enregistrement — ce dernier est déjà exclu d'office).
- Appareils : 2 « iPhone » (appli d'écran d'accueil et Safari = deux appareils) + « Ordinateur ». Pas d'écran pour retirer un appareil.

## 0 ter. 18/11/2026 (~03 h 40 UTC) : relecture du PMS avec Cédric (fil « Corriger les durées et produits du PMS »)
- Serveur vérifié : tous les produits actifs servent dans une recette ; les exemples du seed (Sauce burger, Steak haché surgelé, Salade iceberg, Sauce cheddar maison) sont désactivés depuis le 17/11. Aucun PMS enregistré sur le serveur : le PDF vu par Cédric (avec Sauce burger / steak haché) venait du serveur simulé ou d'un aperçu, pas de la vraie app.
- Branche `claude/project-thread-d6aa7n` : suggestions par défaut des écrans Cuisson, Maintien, Refroidissement, Remise en température et Décongélation remplacées par ses produits (plus de chili, bolognaise, steak, saucisse…). **Pas mise en ligne** (accord requis).
- Pain brioché : **4 jours après achat, 24 h après décongélation** — écrit sur le serveur le 18/11 03:45 UTC (accord de Cédric) et dans `space_diner_v43.sql`. Le PMS (`pms/model.ts`) ajoute une procédure pain (congélation du reste, décongélation à l'ambiante) si un produit « Pain… » existe — sur la branche, pas en ligne.
- Sauces validées par Cédric (18/11 03:47 UTC) et écrites sur le serveur : Sauce UFO 5 → **3 jours** ; Ranch, sauce piquante fumée, pommes cannelle 3 jours ; miel piquant 1 mois ; chutney au bacon **mélangé au dernier moment, reste jeté en fin de service (3 h)**.
- Crème pâtissière à l'amande (poudre Ancel + eau) : **48 h** au frigo (conseil du sachet), écrit sur le serveur le 18/11 03:50 UTC. Checklist Fermeture mise à jour (serveur + v43) : « jetée si plus de 48 h », mélange chutney-bacon jeté chaque soir, samedi = sauces froides seules.
- En attente de Cédric : accord pour la mise en ligne de la PR n°5.

## 0 bis. Suite du 18/11/2026 (~03 h UTC) : clé publishable + fonctions
- Fonctions Supabase **redéployées** (`deploy-supabase.sh … functions`, environnement « haccp-foodtruck » avec accès à api.supabase.com). Migrations : toutes déjà appliquées (16), rien relancé côté base, données réelles intactes.
- `LABEL_TRACES_IN_REGISTRY = true` (traces imprimées enregistrées dans le registre).
- Clé `sb_publishable_…` lue via l'API de gestion et posée dans `app/.env.production` (`VITE_SUPABASE_PUBLISHABLE_KEY`, l'ancienne clé anon reste en secours). Vérifié : `health` et `bootstrap-status` répondent avec la nouvelle clé seule.
- Mis en ligne (PR n°3, accord de Cédric, 03:04 UTC).
- Puis (PR n°4) : à l'achat et en « produit jeté », le champ Produit propose les **produits de Gestion** (recherche dès les premières lettres, sans accents ; bouton « Choisir dans mes produits (N) » = liste complète). Choisir un produit reprend sa conservation. `ProductField` accepte `catalog`, `matchCatalog()` dans `processes/common.tsx`, `ReceptionData.catalog`. Demandé par Cédric (« je suis obligé de taper à la main »).

## 0. Session précédente (18/11/2026 nuit) : lot 3 bis « Achats » + corrections techniques
Branche `claude/project-thread-s0d29q` (poussée, **pas fusionnée** : la fusion met en ligne, accord de Cédric requis). Le lot 7 était déjà fusionné dans `main`.
- **Lecture de l'étiquette** (`app/src/features/reception/scan/`) : à chaque photo d'étiquette, code-barres (ZXing) + texte (Tesseract, français, `parseLabel.ts`) lus **sur l'appareil** ; lot, DLC/DDM, code-barres pré-remplis dans les champs vides, bandeau « à vérifier ». Fichiers OCR copiés au build sous `/ocr/` (plugin `ocrAssets` de `vite.config.ts`, ≈ 4 Mo moteur + 0,7 Mo langue), cache `haccp-ocr` à la 1re utilisation, préchargés en arrière-plan à l'ouverture de la saisie. Testé dans Chromium : étiquette générée lue en ≈ 1 s.
- **Scan du code-barres** (`BarcodeScanner.tsx`) : caméra en direct, repli photo. EAN/UPC → GTIN ; GS1-128 / DataMatrix / QR Digital Link → GTIN + lot (AI 10) + DLC (AI 17) ou DDM (AI 15). Un GTIN déjà reçu redonne le nom et la conservation (`productsByGtin`).
- **Rappel produit** (`app/src/features/recall/`) : onglet de « Documents & contrôle » + carte « Rappel produit » dans Achats (gérant). Recherche par lot ou code-barres sur 2 ans (registre du serveur si connecté, sinon l'appareil), logique = `trace_lot()` refaite en JS (+ GTIN, + étiquettes faites à partir d'étiquettes). « Noter le retrait » = `waste` motif `recall` lié à l'achat / l'étiquette. Fiche de rappel PDF. `listRegistry` accepte un filtre `types`. La RPC `trace_lot` n'est pas utilisée par l'app.
- **Corrections** : quarantaine du `system_test` expliquée (champ `ua` en trop, refusé par le validateur strict) → l'app met le navigateur dans `note`, le validateur accepte aussi `ua` ; `label_printed.may_contain` (traces imprimées) ajouté au contrat ; remise en température : objectif = max(seuil générique, `cook_min_c` du produit) (`ruleForBatch`) ; clé « publishable » prise en charge (`VITE_SUPABASE_PUBLISHABLE_KEY`, sans `Authorization: Bearer` car ce n'est pas un JWT).
- **Mis en ligne le 18/11/2026** (fusion de la PR n°2, accord de Cédric) **sans redéployer les fonctions Supabase** (pas d'accès à api.supabase.com depuis la session). Donc l'enregistrement des traces sur les étiquettes est **désactivé** (`LABEL_TRACES_IN_REGISTRY = false` dans `LabelEditor.tsx`). À faire dans une session qui a accès à Supabase : `bash scripts/deploy-supabase.sh tnikuszcrmsmlictktsj all`, PUIS passer cette constante à true et mettre en ligne. Aucun changement SQL.
- **Clé publishable** : à récupérer dans Supabase › Project Settings › API Keys (l'environnement de cette session n'avait pas accès à api.supabase.com), la mettre dans `app/.env.production` puis vérifier sync, photos, enrôlement et connexion gérant.
- Tests : 783 (vitest), `tsc` OK, `deno check` des fonctions OK. SQL non relancé (aucun changement SQL).

## 1. Infrastructure (tout gratuit)
| Élément | Où | Détail |
|---|---|---|
| Code | GitHub `Randwic/haccp-foodtruck` (privé), branche `main` | Monorepo : `app/` (PWA), `supabase/` (base + Edge Functions), `shared/` (contrat), `docs/`, `scripts/` |
| Application | Cloudflare Workers (static assets), `https://haccp-foodtruck.w6g28nh2fy.workers.dev` | Déployée automatiquement à chaque push sur `main` (`wrangler.jsonc`, build `npm run build`, sortie `app/dist`) |
| Serveur | Supabase projet `tnikuszcrmsmlictktsj` (eu-west-1, offre gratuite) | Déploiement : `bash scripts/deploy-supabase.sh tnikuszcrmsmlictktsj all` (API de gestion ; jeton `sbp_` injecté par le proxy de l'environnement Claude « haccp-foodtruck » sur `api.supabase.com`) |
| Sauvegardes | GitHub `Randwic/haccp-sauvegardes` (privé) | Robot GitHub Actions chaque nuit ~02:41 UTC (heure indicative, GitHub peut décaler de quelques heures) : `base/base.sql`, `base/auth.sql`, `csv/`, `photos/`. Secrets du dépôt : `SUPABASE_DB_PASSWORD`, `SUPABASE_SERVICE_ROLE_KEY` (clé `sb_secret_…`). Testé OK le 14/11 |

Tâches pg_cron sur le serveur : purge registre 03:17, purge mesures capteurs 03:27, purge photos 03:47 (`purge-photos`, secret Vault `purge_photos_secret`), moteur d'alertes toutes les 5 min (`alerts-evaluate`, secret Vault `alerts_evaluate_secret`), keep-alive 06:17.
Secrets de fonctions posés : `ALLOWED_ORIGIN` (URL de l'app), `PURGE_PHOTOS_SECRET`, `ALERTS_EVALUATE_SECRET`, `VAPID_PUBLIC_KEY/PRIVATE_KEY/SUBJECT`. **Pas encore** : `RESEND_API_KEY`, `ALERT_EMAIL_TO` (email d'alerte désactivé).

## 2. Architecture (voir `docs/ARCHITECTURE.md`, `docs/backend-db.md`, `docs/backend-logic.md`, `docs/core-offline.md`, `docs/ui.md`)
- **Contrat** : `shared/types.ts`, `shared/payloads.ts` (formes des saisies par lot), `shared/canonical.ts` (hash), `shared/validation.ts` (validateurs serveur, réutilisés par l'app).
- **Registre infalsifiable** : table `records` en insertion seule (triggers, même pour le propriétaire), chaîne de hash par appareil, corrections = nouvel enregistrement `correction` (original barré). Refus de contenu → **quarantaine** (stocké, chaîne avancée).
- **App** : React 19 + TS + Vite + Tailwind v4, hors-ligne d'abord (Dexie), synchro `sync-push`/`sync-pull`, PIN PBKDF2, design « Space Diner » (thème auto clair/sombre, charte dans `docs/marque/`), icônes Lucide (aucun emoji).
- **Modes** : URL nue = réel ; `?essai` = parcours complet sur serveur simulé (rien envoyé) ; `?demo=unlocked&…` = vitrine (paramètres : `releves`, `procedes`, `receptions`, `etiquettes`, `nettoyage`, `huiles`, `pertes`, `sync`).
- Tests : `cd app && npx vitest run` (783 au 18/11), `npx tsc -b --noEmit`, `bash supabase/tests/run.sh` (835 assertions), `npx -y deno@latest check supabase/functions/*/index.ts`.

## 3. Ce qui est fait et en ligne
| Lot | Contenu | État |
|---|---|---|
| 1 | Socle, compte gérant (inscription unique `bootstrap-manager`), enrôlement auto, PIN, Gestion, design | ✅ |
| 2 | Températures (créneaux, action corrective obligatoire, correction), procédés (refroidissement, remise en T°, cuisson par produit, maintien chaud, décongélation) | ✅ |
| 3 / 3 bis | Achats & réception (photos WebP, fournisseurs), produits jetés ; lecture d'étiquette (OCR), scan code-barres (GS1), rappel produit | 3 ✅ ; 3 bis ✅ sur la branche, **en attente de mise en ligne** |
| 4 / 4 bis | Produits, recettes (préparations + plats du menu, sous-recettes), allergènes ● présents / ○ traces, étiquettes DLC 62 mm (AirPrint), DLC fabricant saisie à la main, tableau allergènes A4 fidèle au PDF de Cédric | ✅ |
| 5 | Nettoyage, checklists, huiles (polaires 25 % / alerte 22 %) | ✅ |
| 6 | Serveur capteurs (`sensor-ingest`, Shelly), moteur d'alertes, Web Push (VAPID), email Resend (inactif) | Serveur ✅ — **écrans à faire** |
| 7 | Serveur documents (bucket `documents`, `documents_expiring`), `verify-integrity`, vue `staff_public` ; écrans Documents (rappels 30 j), assistant PMS (réponses rangées dans les métadonnées du PDF `HaccpPmsAnswers`, version suivante repart du dernier PDF), mode Contrôle (période, intégrité, dossier PDF + CSV) | ✅ sur la branche, **en attente de fusion** |
| 8 | RGPD, durcissement, guide d'installation | À faire |

**Données réelles installées le 17/11** (`supabase/data/space_diner_v43.sql`, idempotent) : établissement « Space Diner », relevés 16:30 et 21:00, 8 équipements (Frigo inox 350 L ≤ 3 °C, Desserte 226 L ≤ 4 °C, Congélateur 120 L ≤ −18 °C, Friteuse, Friteuse d'appoint (nuggets), Bain-marie ≥ 63 °C, Plancha, Machine à sceller), 52 produits (porc 63 °C, poulet/nuggets 74 °C), 8 préparations, 14 plats (allergènes calculés = tableau de Cédric, vérifié par test), 9 tâches de nettoyage du classeur PMS.
**Compte réel** : créé par Cédric (1 gérant, 2 appareils). Registre : 4 saisies d'essai du 15/11 (dont 1 `system_test` en quarantaine `invalid_payload` — **à investiguer** : probablement un payload de test refusé par le validateur).

## 4. À faire (dans l'ordre conseillé)
1. **Lot 3 bis** : mise en ligne après accord de Cédric (fonctions d'abord, puis fusion ; voir §0). Faire relire le PMS généré (lot 7, textes types) avec son classeur.
2. **Écrans lot 6** (remis à plus tard par Cédric le 18/11) : abonnement Web Push (`push-config`, `push-subscribe`, service worker — iOS : PWA installée seulement), liste et prise en compte des alertes (`alert_ack`), Gestion › Capteurs (`rpc('sensor_create')`, jeton affiché une fois, guide `docs/backend-shelly.md`).
3. Essayer la lecture d'étiquette sur de vraies étiquettes Metro (iPad) et ajuster `parseLabel.ts` si besoin.
4. **Lot 8** : RGPD (registre des traitements, export/effacement), durcissement, guide d'installation iPad.
5. Petits points : poser la clé `sb_publishable_…` dans `app/.env.production` (code prêt, voir §0) avant le retrait de la clé anon début 2027.

## 5. En attente de Cédric
- **Valider les allergènes supposés des produits achetés** (traces sur porc, poulet, ketchup, chutney, Worcestershire, sauce cheddar, Ancel…) et les durées supposées : pommes cannelle 72 h (étiquette inconnue), crème pâtissière 6 h (« jetée en fin de service »). Tout est modifiable dans Gestion.
- **Gluten ○ sur les frites** : tableau = friteuse commune ; PMS = friteuse d'appoint séparée pour les nuggets → à trancher.
- Fiches techniques fournisseurs (durées après ouverture), validation à la formation hygiène (décembre 2026).
- Matériel : Brother QL‑820NWB + rouleau **continu** 62 mm (amovible/dissolvable), capteurs : Shelly H&T Gen3 (frigos) ; congélateur : piste Shelly Plus Uni + sonde DS18B20 alimentée (à vérifier avant achat).
- Compte Resend (facultatif) pour l'email d'alerte.

## 6. Méthode de travail (pour économiser l'usage)
- Un seul sous-agent à la fois, avec `isolation: worktree`, `model: opus` ; il commite souvent ; le chef de projet intègre (tests complets), pousse `main`, déploie (`scripts/deploy-supabase.sh`).
- Le propriétaire veut un **travail complet et soigné**, pas de demi-mesure ; captures limitées à l'iPad clair sauf besoin de design.
- Commits en français, terminés par la ligne `Co-Authored-By` et `Claude-Session` fournies par l'environnement.
