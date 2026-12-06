# Interface (lot 1)

## Branchement du core et de l'espace gérant — un seul endroit
`app/src/main.tsx` crée le core **et** l'espace gérant et les passe à `<App core={core} manager={manager} />`.
L'interface ne dépend que de `CoreApi` (`app/src/core/api.ts`, via `useCore()`) et de `ManagerApi`
(`app/src/manager/api.ts`, via `useManager()`).

| Situation | Core | Espace gérant |
|---|---|---|
| `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` | vrai core + `createHttpTransport` | `createSupabaseManagerApi` (fonctions `bootstrap-status`, `bootstrap-manager`, `device-enroll` + supabase-js REST/RLS, session persistée) |
| sans Supabase | vrai core + serveur simulé (`createMockTransport`) | `createMockManagerApi` branché sur ce serveur (écritures répercutées, état gardé dans localStorage) ; premier lancement par défaut, `?mock=seeded` = compte existant `gerant@demo.fr` / `demo-demo-demo` |
| `?demo=…`, `?sync=…`, `?staff=…` | `createFakeCore()` | mock « seeded », déjà connecté |

Paramètres de démo (fakeCore) : `?demo=enrolled|unlocked`, `?sync=pending|error|stale|rejected|offline`, `?staff=empty`,
`&releves=demo` (7 jours de relevés, une correction, une action corrective) ou `&releves=alerte` (+ relevé hors seuil sans action ce matin),
`&procedes=demo` (lots en cours, cuissons, décongélations, historique avec correction et action) ou `&procedes=alerte` (+ refroidissement en retard, cuisson hors seuil sans action),
`&etiquettes=demo` (étiquettes : DLC dépassée / aujourd'hui / demain, correction, perte liée, décongélation terminée à reprendre, lots reçus, plats de la carte pour le tableau des allergènes),
`&receptions=demo` (réceptions sur 3 jours avec refus, photos d'étiquettes dessinées, photos en attente, correction, action corrective, une perte) ou `&receptions=alerte` (+ produit accepté hors température sans action),
`&nettoyage=demo` (10 jours de nettoyages : tâches à jour, à faire, en retard ambre / rouge ; checklists dont un « Non » ; une correction),
`&huiles=demo` (contrôles depuis le dernier changement, bac 2 « à surveiller », correction) ou `&huiles=alerte` (bac 2 hors limite sans action),
`&pertes=demo` (produits jetés de la semaine).
Équipiers factices : Gérant `123456`, Équipier `654321` (blocage 5 min après 5 erreurs).

## Écrans (`app/src/features/`)
| Écran | Fichier | Rôle |
|---|---|---|
| Premier lancement | `setup/SetupFlow.tsx` | si `getDevice()` est null. Hors-ligne → « Connectez l’appareil à Internet pour la première configuration ». `needs_bootstrap` → `BootstrapScreen` (4 étapes : vous, compte email + mot de passe ×2 ≥ 12 car. avec force, PIN 6 chiffres ×2, nom de l’appareil deviné « iPad »/« iPhone » + avertissement « inscription fermée définitivement ») → bootstrap → connexion → `device-enroll` → `core.enrollDevice` → `syncNow`. Sinon `ManagerLoginScreen` (email, mot de passe, nom d’appareil). 409 → bascule vers la connexion (email prérempli) ; 429, 422, mauvais mot de passe : messages lisibles |
| Configuration avancée | `enrollment/EnrollScreen.tsx` | ancien enrôlement manuel (identifiant + jeton), lien en bas de la connexion gérant |
| Gestion | `management/ManagementScreen.tsx` | tuile « Gestion » sur l’accueil si l’équipier déverrouillé est `manager`. Exige Internet + session gérant (sinon mot de passe redemandé, aussi si la session expire). Onglets **Équipements** (`EquipmentSection` : ajout nom + type, seuils préremplis frigo ≤ 4 °C / congélateur ≤ −18 °C « à confirmer selon votre PMS », renommer, retirer/remettre en service, seuils min/max/tolérance avec bouton ±), **Équipe** (`StaffSection` : ajout + PIN ×2, changer le PIN, désactiver/réactiver ; impossible de se désactiver soi-même), **Réglages** (`SettingsSection` : nom, heures des relevés `daily_check_times` 1 à 6 « HH:MM » sans doublon, verrouillage auto 1–30 min, interrupteur « Créneau oublié la veille reste à faire » (`missed_slot_carry_over`), « DLC après décongélation (jours) » 0–30 (`thaw_dlc_days`), déconnexion gérant). Confirmation pour chaque action sensible ; `core.syncNow()` après chaque écriture |
| Verrouillage | `lock/LockScreen.tsx` | tuiles équipiers (initiales), pavé PIN, « PIN incorrect », « Bloqué, réessayez dans 4 min 32 s » ; équipe vide → message + « Réessayer » (`syncNow()`), rechargement auto sur `onSyncStatusChange` |
| Aujourd'hui | `today/TodayScreen.tsx` | bandeaux rouges (relevé ou procédé hors seuil sans action corrective) ; rappel des lots chronométrés en cours (« 1 refroidissement en cours · 1 h 12 restante », ambre puis rouge) ; tuiles **Températures**, **Refroidissement**, **Remise en température**, **Cuisson & maintien**, **Décongélation**, **Achats & réception**, **Étiquettes DLC**, **Produits jetés**, **Nettoyage**, **Huiles de friture** avec compteurs réels ; rappels des checklists (icône + texte) ; autres modules « Bientôt » ; outils |
| Procédés | `processes/` | voir « Module Procédés » ci-dessous |
| Températures | `temperatures/TemperaturesScreen.tsx` | voir « Module Températures » ci-dessous |
| Achats & réception | `reception/ReceptionScreen.tsx` | voir « Module Réception » ci-dessous |
| Produits jetés | `reception/WasteScreen.tsx` | tuile dédiée : voir « Produits jetés » ci-dessous |
| Nettoyage | `cleaning/CleaningScreen.tsx` | voir « Module Nettoyage » ci-dessous |
| Huiles de friture | `oil/OilScreen.tsx` | voir « Module Huiles » ci-dessous |
| Étiquettes DLC | `labels/LabelsScreen.tsx` | voir « Module Étiquettes » ci-dessous |
| Tableau des allergènes | `labels/AllergenTableScreen.tsx` | depuis l'accueil (Outils), les Étiquettes et Gestion › Recettes |
| Test d'enregistrement | `system-test/SystemTestPanel.tsx` | `addRecord('system_test')`, 20 derniers enregistrements (heure, auteur, statut) |

Enchaînement, en-tête et verrouillage auto : `app/src/ui/AppShell.tsx`, `AppHeader.tsx`, `hooks/useAutoLock.ts`
(`getSettings().auto_lock_minutes`, défaut 5 ; revérifié au retour au premier plan car iOS suspend les minuteries).

## Module Températures (`app/src/features/temperatures/`)
- **Calcul pur** : `schedule.ts` (créneaux `settings.daily_check_times` en heure locale de `establishment.timezone`,
  changements d'heure compris ; créneau en cours = le plus récent passé, éventuellement celui de la veille ; une enceinte
  est « à faire » sans relevé depuis ce créneau ; `enclosureStatuses`, `summarize`), `readings.ts` (`buildReadings` :
  relevés reconstruits depuis le registre, corrections en chaîne rattachées à l'original, actions correctives liées au
  relevé ou à l'une de ses corrections, `missingAction` = valeur en vigueur hors seuil sans action).
- **Données** : `useTemperatureData.ts` (équipements `fridge`/`freezer` actifs, seuils, relevés des 9 derniers jours,
  rechargés à chaque changement de synchro) ; seuil = celui de l'équipement pour `temperature_check`, sinon le générique,
  sinon défaut du type (frigo ≤ 4 °C, congélateur ≤ −18 °C, affiché « par défaut »).
- **Écrans** : liste des enceintes (dernier relevé, statut du créneau, actions manquantes), saisie (`ReadingEntry`),
  action corrective bloquante après un relevé hors seuil, historique 7 jours par jour / enceinte (valeur, heure, auteur,
  conformité, action liée, synchro), correction (`CorrectionView` : nouvelle valeur + motif obligatoire →
  `addRecord('correction', { reason, replacement }, { supersedes_id: dernière version })`, original barré).
  Payloads pré-validés par `shared/validation.ts` (`validatePayload`).
- **Réutilisable par les procédés** : `ui/components/TemperatureInput.tsx` (interface documentée dans le fichier) +
  `ui/temperature.ts` (`isInRange`, `formatTemperature`, `describeThreshold`) ;
  `features/corrective-action/CorrectiveActionFlow.tsx` (`relatedRecordId`, `subject`, `detail`, `onDone`) et
  `actions.ts` (libellés des 6 actions du contrat).

## Module Procédés (`app/src/features/processes/`)
- **Calcul pur** (testé dans `processes.test.ts`) : `thresholds.ts` (seuil générique `equipment_id` null du `check_type`,
  sinon `DEFAULT_PROCESS_THRESHOLDS` ; durée max = `tolerance_minutes`, 0 → défaut), `entries.ts` (enregistrements
  d'origine + corrections en chaîne + actions correctives ; lots reconstruits par `batch_id` : ils survivent au
  rechargement), `timing.ts` (`evaluateEnd` : `in_range` et `duration_min` calculés par l'app, minutes arrondies au-dessus,
  bornées à 1440 ; chronomètre ok → ambre dans le dernier quart du délai (≥ 15 min) → rouge une fois dépassé, échéance
  incluse ; DLC par défaut = date locale de fin + `settings.thaw_dlc_days`), `notifications.ts` (échéance signalée une
  fois par lot : `Notification` via le service worker si permise — demandée au démarrage d'un lot —, sinon toast + vibration).
- **Données** : `useProcessData.ts` (équipements, seuils, réglages, 9 jours de `cooling`/`reheating`/`thawing`/
  `hot_holding`/`cooking_check`/`correction`/`corrective_action`, rechargés à chaque synchro) ; `DeadlineWatcher`
  monté dans `AppShell` tant qu'un équipier est connecté.
- **Écrans** : `TimedProcessScreen` (refroidissement et remise en température : lots en cours avec chronomètre et barre,
  démarrage — avertissement si départ < 63 °C —, mesure intermédiaire, clôture avec aperçu « objectif / délai »,
  action corrective obligatoire liée à l'étape `end`, historique par lot, correction d'une étape), `CookingScreen`
  (cuisson à cœur et maintien au chaud, suggestions des produits récents, équipement `hot_holding` facultatif),
  `ThawingScreen` (produit + frigo actif, décongélations en cours, fin avec DLC modifiable et raccourcis J+n,
  correction de la DLC). Corrections : `CorrectionForms.tsx` (motif obligatoire, remplacement complet, original barré).
  Tous les payloads passent par `validatePayload` avant `addRecord`.

## Module Nettoyage (`app/src/features/cleaning/`, lot 5)
- **Calcul pur** (`schedule.ts`, testé dans `cleaning.test.ts`, jours locaux de `establishment.timezone`) : `after_service`
  = une fois par jour de service (jour local avec au moins une saisie HACCP) ; services manqués depuis la dernière fois :
  1 → ambre, ≥ 2 → rouge. `daily` : 1–2 jours de retard → ambre, ≥ 3 → rouge. `weekly` : 7 jours glissants depuis la
  dernière fois (1–2 j → ambre, ≥ 3 → rouge). `monthly` : 30 jours (1–6 j → ambre, ≥ 7 → rouge). Jamais faite dans la
  fenêtre de 45 jours → « à faire » sans retard. Rappels des checklists : ouverture chaque jour avant le premier créneau
  de relevé (ambre ensuite), fermeture une fois le dernier créneau passé, nuisibles hebdomadaire, « autre » sur demande.
- **Données** (`model.ts`, `useCleaningData.ts`) : tâches et checklists (désactivées comprises) via
  `core.listCleaningTasks/listChecklists`, 45 jours de `cleaning_done`/`checklist_done`/`correction`, jours de service
  (saisies des 10 derniers jours), état des photos ; corrections en chaîne (`buildEntries`).
- **Écrans** : « À faire maintenant » (plus urgent d'abord, badge icône + texte), « À jour », checklists, « Fait
  aujourd'hui » ; fiche d'une tâche (`TaskSheet` : produit, mode opératoire, commentaire facultatif, 0..3 photos,
  « Fait » → `cleaning_done`) ; `ChecklistRun` : gros Oui/Non par point, « Point critique » pour `required`, commentaire
  obligatoire pour tout « Non », `all_ok` = toutes les réponses ok (`checklistPayload`, sinon quarantaine serveur), tous
  les points doivent être renseignés (contrat : une réponse par point) ; historique 30 jours (onglets Nettoyages /
  Checklists) et correction (motif obligatoire, valeurs d'origine barrées via `diffCleaning`/`diffChecklist`).
- **Accueil** : rappels « Checklist … » (ouverture directe), tuile Nettoyage (très en retard / en retard / à faire /
  checklists à faire).

## Module Huiles de friture (`app/src/features/oil/`, lot 5)
- **Calcul pur** (`model.ts`, testé dans `OilScreen.test.tsx`) : limites `settings.oil_polar_max` / `oil_polar_warn`
  (défauts `DEFAULT_OIL_SETTINGS`), niveau vert < alerte ≤ ambre ≤ limite < rouge, `in_range` = valeur ≤ limite (calculé à la
  saisie), par bac : dernier contrôle / changement, contrôles depuis le dernier changement (graphe), actions manquantes.
- **Écrans** : un panneau par bac `fryer_vat` (valeur, jauge `OilGauge` role=meter, graphe SVG `OilTrend` depuis le
  changement, « Contrôle », « Changer l'huile », « Historique ») ; contrôle au `NumberPad` (0..50, une décimale) + méthode
  testeur / bandelette (dernière méthode mémorisée sur l'appareil) ; au-delà de la limite : écran bloquant d'action
  corrective — « Changer l'huile » enregistre `oil_change` + `corrective_action` (`discard`, commentaire), ou « Autre action
  corrective » (`CorrectiveActionFlow`) ; historique 30 jours par bac, correction d'un contrôle (conformité recalculée,
  action exigée si la correction est hors limite) ou du commentaire d'un changement.
- **Gestion › Réglages** : limite (10..30 %, pas de 0,5) et seuil d'alerte (< limite), avertissement au-delà de 25 %.

## Produits jetés (`reception/WasteScreen.tsx`, lot 5)
Tuile dédiée (total des 7 derniers jours) : « Déclarer un produit jeté » (même `WasteForm`, suggestions
`wasteSuggestions` : étiquettes en cours, produits récemment achetés, catalogue), total de la semaine par motif, historique
30 jours. Toujours accessible depuis Achats & réception et par le bouton « Jeté » des étiquettes.

## Lot 3 bis : lecture d'étiquette, code-barres, rappel produit

- `reception/scan/` : `parseLabel.ts` (texte OCR → lot, DLC/DDM, GTIN ; mots-clés FR + EN/IT/ES/DE, dates d'emballage/abattage écartées, confusions O/0 I/1), `gtin.ts` (clé GS1, GS1-128, DataMatrix, Digital Link), `reader.ts` (Tesseract + ZXing, chargés à la demande), `BarcodeScanner.tsx` (caméra arrière, repli photo), `register.tsx` (branché dans `main.tsx`). Les tests n'enregistrent rien : l'interface cache ces fonctions.
- Saisie d'un produit : la photo d'étiquette est juste sous le nom ; « Lecture de l'étiquette… » puis « Lu sur l'étiquette : lot, DLC… Vérifiez avant de valider » ; seuls les champs vides sont remplis. Bouton « Scanner le code-barres », code-barres affiché avec « Effacer ».
- `recall/` : onglet « Rappel produit » de Documents & contrôle (et carte dans Achats, gérant). `model.ts` (`traceRecall`), `RecallTab.tsx`, `pdf.ts` (fiche de rappel).

## Module Réception (`app/src/features/reception/`, lot 3)
Libellés « achats » (lot 5, le gérant va chercher sa marchandise) : « Achats & réception », étape « Approvisionnement »,
« Fournisseur / magasin », « N° de ticket ou de facture (facultatif) », « Transport conforme (glacière / caisson isotherme,
trajet court) ? », « Emballages intacts ? » ; contrat `reception` inchangé (`delivery_note`, `vehicle_ok`).

- **Calcul pur** (`model.ts`, testé dans `reception.test.ts`) : lecture des payloads `reception`/`waste`, réceptions
  reconstruites par `buildEntries` (corrections en chaîne, actions correctives liées à une version), seuils par
  conservation `RECEPTION_THRESHOLDS` (frigo ≤ 4 °C, congélateur ≤ −18 °C, ambiant sans contrôle — « à confirmer selon
  votre PMS », non configurables tant que le contrat n'a pas de seuil par conservation), `missingAction` = ligne acceptée
  hors seuil sans action, `diffReception` (ce qu'une correction a changé), suggestions de produits par fournisseur,
  `matchingReceptions` (lien perte → réception), `summarizeReceptions` (accueil).
- **Données** : `useReceptionData.ts` (fournisseurs y compris désactivés, 32 jours de `reception`/`waste`/`correction`/
  `corrective_action`, état des photos via `getPhotoStatuses`, rechargés à chaque changement de synchro).
- **Écrans** : accueil du module (actions manquantes, photos en attente / refusées, « Nouvelle réception »,
  « Perte / produit jeté », réceptions du jour, refus des 7 jours) ; `ReceptionForm` en 3 étapes (1 Livraison :
  fournisseur en cartes + « Nouveau fournisseur » pour le gérant (`NewSupplierModal`, Internet + session gérant, mot de
  passe redemandé si besoin), n° de BL, photo du BL, véhicule / emballages Oui/Non ; 2 Produits : `ItemEditor` — produit
  (suggestions du fournisseur, conservation reprise), lot, DLC ou DDM (`type=date`, DLC dépassée signalée), conservation,
  `TemperatureInput` (obligatoire hors ambiant), photos d'étiquette 0..5, décision Accepté/Refusé + motif obligatoire ;
  ligne acceptée hors seuil → encadré rouge « Refuser ce produit » / « Accepter avec action corrective » ; 3 Validation :
  récapitulatif, commentaire, enregistrement), plafond de 20 photos (compteur « photos n/20 ») ; après l'enregistrement,
  `CorrectiveActionFlow` lié à la réception si besoin. `WasteForm` (produit, lots déjà reçus en pastilles, quantité,
  motif parmi les 6 du contrat, commentaire obligatoire si « Autre », photo, lien facultatif vers une réception).
  `ReceptionHistory` (30 jours, onglets Réceptions / Pertes, filtre par fournisseur, refus en rouge, miniatures plein
  écran, statut d'envoi des photos, corrections : motif + valeurs d'origine barrées, actions correctives, « Corriger »
  rouvre le parcours pré-rempli avec motif obligatoire → `correction` qui vise la dernière version).
- **Points d'extension** (`extensions.ts`) : `registerReceptionExtensions({ readLabel, scanBarcode })` — lecture OCR
  d'une photo d'étiquette (pré-remplit les champs vides, « Lu sur l'étiquette : vérifiez »), scan GTIN (bouton affiché
  seulement si branché) ; `findByLot` (model.ts) pour la recherche de lot / rappel.

## Module Étiquettes (`app/src/features/labels/`, lot 4)
- **Calcul pur** (`model.ts`, testé dans `labels.test.ts`) : DLC = début + durée de vie en heures réelles
  (`computeDlc`, changements d'heure compris), saisie date/heure locale ↔ UTC (`fromLocalInputs`/`toLocalInputs`,
  fuseau de l'établissement), DLC d'une décongélation du module Procédés = 23:59 du jour indiqué (`dlcFromDate`),
  contrôles du contrat (`dlcProblem` : après la fabrication, ≤ 3 ans, garde-fou contre une faute de frappe), allergènes d'une recette = union ingrédients +
  supplémentaires dans l'ordre de l'annexe II (`recipeAllergens`, `allergenSources`), étiquettes reconstruites
  (`buildLabels` : corrections en chaîne, perte liée par `related_record_id`), échéances (`dueState`/`dueItems` :
  dépassée, aujourd'hui, demain en jours locaux), lots reçus pour un produit (`recentLots`, libellés rapprochés par mots :
  « Pain burger » ~ « Pain burger brioché »), lot interne `P1511-1430`, durées conviviales (`formatShelfLife`).
- **Mise en page** (`layout.ts`) : liste d'éléments positionnés en points (texte, cadre, filet, cercle), utilisée À LA
  FOIS par l'aperçu SVG et par le PDF → aperçu fidèle (largeurs imposées via `textLength`). Marges 3 mm (zone
  imprimable du 62 mm), nom en très gras (2 lignes), « Ouvert le / Préparé le / Décongelé le », cadre « À CONSOMMER
  JUSQU'AU <jour> » + date-heure en très gros, conservation, allergènes en gras (jamais tronqués) ou « Aucun allergène
  déclaré », lot, initiales de l'opérateur, petit logo Space Diner monochrome. Contenu réduit jusqu'à 60 % si besoin, au-delà
  `overflow` (message : augmenter la hauteur).
- **Polices** (`fonts.ts`, `fonts/`) : Inter Regular / Bold / Black, sous-ensemble latin-français converti en TrueType
  (OFL, `fonts/OFL.txt` ; les CFF sous-ensemblés par pdf-lib sont illisibles), précachées (`ttf` dans `globPatterns`).
- **PDF** (`pdf.ts`, pdf-lib + @pdf-lib/fontkit, MIT, chargés à la demande) : étiquette 62 mm × hauteur (175,7 pt de
  large), une page par copie ; tableau des allergènes A4 paysage (coches noires, pagination, mention légale).
- **Impression** (`printing.ts`, méthode documentée en tête du fichier) : **principale** = PDF au format exact partagé par
  la feuille de partage iOS (`navigator.share({ files })` → « Imprimer » → Brother QL-820NWB AirPrint) ; fonctionne aussi
  dans l'app installée. Le PDF est généré dès l'aperçu (Safari n'autorise le partage que pendant le toucher). Repli :
  ouverture du PDF dans un onglet, sinon téléchargement. **Secours** = « Impression directe » (`window.print()` sur une vue
  dédiée `#label-print-root`, `@page { size: 62mm <h>mm; margin: 0 }`, une page par copie) — Safari iOS peut y ajouter
  des marges / mettre à l'échelle selon la version. Après l'impression : « Étiquette imprimée ? » → seul « Oui »
  enregistre `label_printed` (validé par `validatePayload`).
- **Écrans** : accueil du module (3 parcours, bandeau rouge si DLC dépassée, « Produits arrivant à échéance » avec
  « Jeté » → `waste` motif `expired` + `related_record_id`, et « Épuisé » — retiré de la liste sur cet appareil seulement,
  rien au registre —, étiquettes du jour) ; parcours en 2 touches : produit / recette / décongélation terminée → aperçu
  (`LabelEditor` : DLC date + heure modifiables, « Rétablir », lots reçus en pastilles → `source_record_ids`, lot interne
  pour une préparation, copies 1..20) → « Imprimer / Partager » ; historique 7 jours (original barré, perte, synchro) et
  correction (DLC, lot, copies, motif) puis réimpression de l'étiquette corrigée (sans nouvel enregistrement).
  Tuile de l'accueil : « 1 DLC dépassée » (rouge), « 2 produits à DLC aujourd'hui » (ambre), « … demain ».
- **Hauteur d'étiquette** : Gestion › Réglages › « Étiquettes DLC — cet appareil » (`labelSettings.ts`, localStorage,
  29–100 mm, défaut 50).
- **Tableau des allergènes** : recettes actives × 14 allergènes (`ALLERGEN_LABELS`), option « Afficher aussi les
  produits », date de mise à jour = dernière modification d'une recette ou d'un produit affiché, mention légale,
  impression A4 (PDF partagé ou `window.print` sur `#a4-print-root`, `@page A4 landscape`).

## Lot 4 bis : traces, plats du menu, cuisson par produit
- **Calcul pur** (`labels/allergens.ts`, testé dans `allergens.test.ts`) : présents = union récursive (produits +
  préparations + ajoutés) ; « peut en contenir » = union récursive des `may_contain` moins les présents ; origine par
  ingrédient direct ; anti-cycle (`cycles`, `wouldCreateCycle`). `allergenTable.ts` : plats du menu actifs groupés par
  rubrique (Croq'Brioche, Dessert, Frites, Menu enfant, autres ; casse / apostrophe ignorées).
- **Gestion › Produits** : « Allergènes présents » et « Peut en contenir (traces) » (ronds ambre), exclusifs ; « Durée de
  vie après ouverture » avec l'option « Selon l'étiquette du fabricant » ; « Température à cœur minimale (cuisson /
  remise en température) » (40–100 °C, raccourcis 63 / 70 / 74 °C, « Seuil générique »).
- **Gestion › Recettes** : onglets Menu / Préparations ; type (Préparation maison / Plat du menu), rubrique (suggestions),
  préparations utilisées (une préparation qui bouclerait est grisée), produits, allergènes ajoutés, traces propres,
  panneau collant « Allergènes calculés » (● présents rose, ○ traces ambre, origine) ; durée de vie masquée pour un plat.
- **Étiquettes** : « Préparation maison » ne propose que les préparations ; ouverture d'un produit « selon l'étiquette »
  → « DLC lue sur l'emballage » (date obligatoire, heure facultative = 23:59) ; l'étiquette imprime les allergènes en
  gras et « Traces possibles : … » dessous (traces hors payload, relues dans le catalogue à la réimpression).
- **Tableau des allergènes** : affiche du propriétaire (fond noir, cadre rose, `BrandLogo`, titre cyan Bowlby One,
  sous-titre jaune, ● présent / ○ peut en contenir, légende, mention remorque / boissons, « Une allergie ? »), plats du
  menu seulement ; iPad : affiche ; iPhone : liste par plat ; PDF A4 paysage (pdf-lib, Bowlby One WOFF intégré,
  pagination) ; impression directe = même affiche (`print-color-adjust: exact`).
- **Cuisson à cœur** : produits du catalogue avec `cook_min_c` en pastilles (« Porc effiloché BBQ ≥ 63 °C »), saisie
  libre possible (nom reconnu sans accents ni casse) ; seuil appliqué = `cook_min_c`, sinon générique ; payload inchangé.
- **Démo `?demo=`** : l'espace gérant simulé reçoit `referenceSink: fakeCore.simulate` et le même catalogue : un produit /
  une recette créés dans Gestion apparaissent aussitôt dans Étiquettes, Cuisson…

## Gestion › Nettoyage et Checklists (lot 5)
`management/CleaningSection.tsx` (zone / équipement, fréquence, produit, mode opératoire) et `ChecklistSection.tsx` (nom,
nature, points ordonnés : ajouter / retirer / monter / descendre, libellé, point critique) : ajout, modification,
désactivation (jamais de suppression). Identifiants de points stables : un point existant garde son id ; un nouveau point
reçoit un slug unique (`checklistItemId`, [a-z0-9_], ≤ 40). `ManagerApi` : `listCleaningTasks`, `addCleaningTask`,
`updateCleaningTask`, `listChecklists`, `addChecklist`, `updateChecklist` ; `ManagerSettings.oil_polar_max/oil_polar_warn`.

## Gestion › Produits et Recettes (lot 4)
`management/ProductSection.tsx`, `RecipeSection.tsx`, `catalogFields.tsx` : ajout / modification / désactivation (jamais de
suppression) ; 14 allergènes en grandes cases à cocher ; conservation Frigo / Congélateur / Ambiant ; durées de vie saisies
en jours ou heures avec raccourcis (24 h, 2, 3, 7 jours) et « Non applicable » (produits) ; recette = ingrédients choisis
parmi les produits + allergènes supplémentaires (ceux déjà apportés par un ingrédient sont cochés et verrouillés),
encadré « Allergènes de la recette (calculés) » collant, mis à jour en direct avec leur origine ; mention « à vérifier sur
vos fiches fournisseurs / votre PMS ». `ManagerApi` : `listProducts`, `addProduct`, `updateProduct`, `listRecipes`,
`addRecipe`, `updateRecipe` (Supabase : tables `products` / `recipes`, RLS gérant ; mock : répercuté au serveur simulé).

## Photos (`app/src/ui/photos/`)
`PhotoPicker` (`<input type=file accept=image/* capture=environment>`, compression par `core.addPhoto`, miniatures
retirables — un brouillon retiré est effacé —, plafond par champ et global), `PhotoThumb` / `PhotoGallery` (pastille
« en attente » / « refusée »), `PhotoViewer` (plein écran, précédente/suivante, Échap), `usePhotoUrl` (copie locale, sinon
`manager.downloadPhoto` si une session gérant existe). Gestion › **Fournisseurs** (`management/SupplierSection.tsx`) :
ajout (nom, téléphone, email facultatifs, `normalizeSupplierInput`), modification, désactivation / réactivation.

## Synchro et PWA (`app/src/ui/`)
- `SyncIndicator.tsx` + `syncState.ts` : vert « Tout est synchronisé », orange « N saisies en attente » (ou « N photos
  en attente »), rouge si erreur, saisies ou photos refusées, attente > 24 h ; détail (dont photos en attente / refusées)
  + « Synchroniser maintenant » au toucher. Le `.wasm` de l'encodeur WebP est précaché (hors-ligne).
- `pwa/InstallBanner.tsx`, `pwa/InstallGuide.tsx` : bannière si non installée (`display-mode: standalone` / `navigator.standalone`), guide illustré iPhone/iPad.
- `pwa/UpdatePrompt.tsx` : « Nouvelle version disponible – Mettre à jour » (`useRegisterSW`).
- `pwa/OfflineBanner.tsx` : « Hors-ligne – vos saisies sont enregistrées sur l'appareil ».
- `requestPersistentStorage()` appelé au démarrage (résultat visible dans le détail de synchro).

## Composants (`app/src/ui/components/`)
`Button` (≥ 56 px), `Tile` (`layout="card"` module, `"row"` outil, `status`/`tone` pour un compteur),
`TemperatureInput` (pavé numérique intégré, touche « − » et virgule, 1 décimale, −50..300, « Conforme »/« Hors seuil » en direct), `NumberPad` (pavé générique : `min`, `max`, `decimals`, `unit`, `status`, `tone` ; calcul pur dans `ui/numberPad.ts`), `Badge`, `Modal` (role=dialog, Échap, focus piégé), `PinPad` (touches ≥ 64 px, haptique, clavier physique), `PinSetup` (nouveau PIN saisi deux fois, refuse 000000/123456…), `TextField` + `Notice`, `Toast` (aria-live).
Les PIN sont hachés dans l’app (`hashPin`, PBKDF2) : seuls `pin_salt`/`pin_hash` sont envoyés.
Thème clair/sombre automatique, contrastes AA, focus cyan visible, zones sûres (`safe-pt/pb/px` dans `ui/theme.css`).

## Tests
`cd app && npx vitest run` — premier lancement (création complète avec vrai core, 409, 429, mauvais mot de passe, hors-ligne, serveur injoignable), configuration avancée, Gestion (accès, session expirée, équipements, seuils, équipe, réglages, répercussion dans la base locale), PIN OK/KO/bloqué, équipe vide, verrouillage auto, synchro, enregistrement test, températures (saisie conforme, hors seuil →
action corrective obligatoire, action manquante signalée après rechargement, correction avec original barré, correction
hors seuil → action, compteur de l'accueil), créneaux (Europe/Paris, changements d'heure, report du créneau oublié
désactivable), heures de relevé, report et DLC après décongélation (Réglages), procédés (refroidissement conforme, hors délai →
action corrective, lot en cours après rechargement, remise en température, cuisson hors seuil, décongélation avec DLC,
correction d'une étape, compteurs de l'accueil), étiquettes (DLC Europe/Paris et changement d'heure, allergènes d'une recette, parcours ouverture / préparation / décongélation jusqu'au `label_printed`, partage d'un PDF 62 mm, échéances et « Jeté », correction), PDF (175,7 × 141,7 pt, une page par copie, A4), Gestion › Produits / Recettes / hauteur d'étiquette, tableau des allergènes, migration Dexie v3 ; lot 5 : échéances du nettoyage (Europe/Paris, changement d'heure, jours de service), rappels des checklists, tâche faite avec photo, checklist avec un « Non » (commentaire obligatoire, `all_ok`), corrections, contrôle d'huile conforme / à surveiller / hors limite (action corrective, « Changer l'huile »), historique et correction, `NumberPad`, réglages huile, Gestion › Nettoyage / Checklists (ids stables, répercussion dans la base locale), produits jetés (suggestions, total de la semaine), libellés Achats & réception.

## Identité visuelle (Space Diner)
- **Jetons** : `app/src/ui/theme.css` — variables CSS (`--canvas`, `--surface`, `--elevated`, `--pressed`, `--sunken`,
  `--line(-strong)`, `--fg(-muted|-subtle)`, `--accent`, `--ok`, `--warn`, `--danger(-strong)`…) redéfinies sous
  `prefers-color-scheme: dark`, exposées à Tailwind via `@theme inline` (`bg-surface`, `text-fg-muted`, `border-line`,
  `bg-ok-soft`, `shadow-card`…). **Aucune couleur Tailwind brute (slate, sky…) ni hex dans les composants.**
- **Couleurs** : sombre = fond noir #000000 (cartes #121212, gris neutres sans teinte bleue), texte blanc chrome #F4F1EC,
  action cyan #22E6F2 ; clair = fond #F5F4F1, cartes blanches, texte #111111, action cyan foncé #0A6C75. Charte « noir »
  depuis décembre 2026 (plus de bleu nuit). Rose néon #FF2E97 = marque uniquement (logo, filet), jamais
  une erreur. États HACCP : vert = conforme, ambre/jaune = à faire, rouge = alerte (#FF5F57 / #BF2323, distinct du rose),
  toujours accompagnés d'une icône.
- **Contrastes (WCAG)** — sombre : texte 16,6:1 (cartes), secondaire 8,8:1, tertiaire 6,4:1 (≥ 4,8 sur `--pressed`), cyan/noir 13,7:1,
  badges ok 8,4 / attente 9,8 / erreur 5,4:1, bouton danger 4,8:1. Clair : texte 18,9:1, secondaire 8,6:1, tertiaire 6,4:1
  (≥ 5,2 sur `--pressed`), bouton principal blanc/#0A6C75 6,1:1, badges ok 5,4 / attente 5,0 / erreur 4,9:1, danger 5,6:1.
- **Marque** : `ui/brand.tsx` — `BrandLogo` (SVG, « DINER » en Bowlby One auto-hébergée via `@fontsource/bowlby-one`,
  lueur rose subtile en sombre seulement) et `BrandStripe` (3 tubes : rose, cyan, chrome). En-tête, verrouillage,
  première configuration. Police de l'interface : police système (SF Pro sur iOS), chiffres tabulaires pour heures/températures.
- **Icônes** : Lucide (`lucide-react`) via `ui/icons.tsx` uniquement (épaisseur 1,75). Aucun emoji ni pictogramme Unicode.
- **Icônes PWA** : `cd app && node scripts/generate-icons.mjs` (rend `BrandLogo` sur fond noir avec Playwright).

## Documents & contrôle (`app/src/features/documents/`, `control/`, `pms/`, lot 7)
Écran gérant ouvert par la tuile « Documents & PMS » (`DocumentsScreen.tsx`), 3 onglets ; session gérant via `management/useManagerSession.tsx`.
- **Mode Contrôle** (`control/`) : période (aujourd'hui, 7 j, 30 j, dates), registre complet du serveur (`listRegistry`) complété par les saisies non envoyées de l'appareil, sinon appareil seul. Écarts et actions correctives, corrections, photos. Intégrité : `verify-integrity` si connecté, sinon `integrity.ts` en local. Exports : dossier PDF A4 (`pdf.ts`, photos en option, 60 max) et CSV (`;`, BOM, protégé contre les formules).
- **Documents** : PDF ou photo (≤ 10 Mo, photo ramenée en JPEG ≤ 2400 px), envoi dans le bucket privé `documents` (`upsert:false`) puis fiche ; jamais supprimé, archivé. Rappels 30 jours avant l'échéance, liste des documents souvent demandés lors d'un contrôle.
- **Plan (PMS)** (`pms/`) : questionnaire en 4 étapes pré-rempli (brouillon local `haccp.pms-draft.v1`), plan construit avec les données de l'app (équipements, seuils, produits, recettes, allergènes, nettoyage), PDF via `documents/report.ts`. Les réponses sont rangées dans les métadonnées du PDF (`HaccpPmsAnswers`) ; enregistré comme document `pms`, valable 1 an, l'ancienne version archivée.
