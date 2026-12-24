// Espace gérant : création du compte, connexion, enrôlement de l'appareil et paramétrage
// (équipements, seuils, équipe, réglages). L'interface ne dépend que de cette interface ;
// implémentations : Supabase (./supabaseManager.ts) et mémoire (./mockManager.ts).
import type { DeviceEnrollResponse, Equipment, EquipmentKind, HaccpRecord, RecordType, StaffMember, StaffRole, Threshold } from '../../../shared/types.ts'
import type { Allergen, Checklist, ChecklistItem, CleaningFrequency, CleaningTask, DocumentCategory, DocumentRef, IntegrityReport, Product, Recipe, StorageMode, Supplier } from '../../../shared/payloads.ts'

export interface BootstrapStatus {
  needs_bootstrap: boolean
  establishment_name: string
}

export interface BootstrapInput {
  email: string
  password: string
  display_name: string
  pin_salt: string
  pin_hash: string
  establishment_name: string
}

/** Membre de l'équipe vu par le gérant (sans le PIN haché). */
export type ManagedStaff = Pick<StaffMember, 'id' | 'display_name' | 'role' | 'active' | 'updated_at'> & {
  /** Lot 8 (RGPD) : date d'ajout. */
  created_at?: string
  /** Lot 8 : date de désactivation (départ), tenue par le serveur. */
  deactivated_at?: string | null
  /** Lot 8 : date de remise de la note d'information (AAAA-MM-JJ). */
  privacy_notice_on?: string | null
  /** Lot 8 : données personnelles effacées (nom remplacé par « Ancien équipier n° N »). Définitif. */
  forgotten_at?: string | null
}

/** Lot 8 : ligne du journal d'audit d'une fiche de l'équipe (secrets masqués par le serveur). */
export interface StaffAuditEntry {
  at: string
  action: string // INSERT | UPDATE | DELETE | RGPD_FORGET
  old: Record<string, unknown> | null
  new: Record<string, unknown> | null
}

export interface ThresholdInput {
  equipment_id: string
  check_type: RecordType
  min_c: number | null
  max_c: number | null
  tolerance_minutes: number
}

export interface ManagerSettings {
  establishment_name: string
  auto_lock_minutes: number
  /** Heures des relevés d'enceintes, « HH:MM » heure locale de l'établissement, 1 à 6, triées. */
  daily_check_times: string[]
  /** Un créneau de relevé oublié la veille reste « à faire » avant le premier créneau du jour. */
  missed_slot_carry_over: boolean
  /** DLC proposée après décongélation : jours à partir de la fin (0..30). */
  thaw_dlc_days: number
  /** Lot 5 : limite des composés polaires en % (légale 25), 10..30, une décimale. */
  oil_polar_max: number
  /** Lot 5 : seuil d'alerte préventive en % (défaut 22), > 0 et < oil_polar_max. */
  oil_polar_warn: number
  /** Lot 9 : écart admis lors de la vérification d'un thermomètre, °C (0,1..2, une décimale). */
  thermometer_tolerance_c: number
  /** Lot 9 : vérifier chaque thermomètre au moins tous les N jours (1..365). */
  thermometer_check_days: number
  /** Jour d'ouverture « AAAA-MM-JJ » : avant, alertes et rappels en pause. null = déjà ouvert. */
  opening_date?: string | null
  /** Jours travaillés (1 = lundi … 7 = dimanche), null = tous les jours. */
  service_days?: number[] | null
  /** Lot 10 : boutons « Je commence / Je termine mon service » sur l'accueil (défaut true). */
  service_assistant?: boolean
}

/** Lot 10 : tableau des allergènes publié pour les clients (page publique /allergenes, QR code). */
export interface PublishedAllergenBoard {
  data: AllergenBoardData
  published_at: string
}
export interface AllergenBoardData {
  establishment_name: string
  updated_label: string
  groups: { title: string; rows: { name: string; allergens: string[]; traces: string[] }[] }[]
}

/** Fournisseur saisi par le gérant (téléphone et email facultatifs : null pour effacer). */
export interface SupplierInput {
  name: string
  phone?: string | null
  email?: string | null
}

/**
 * Produit saisi par le gérant (durées de vie en heures). Après ouverture : null = « selon l'étiquette du
 * fabricant » (DLC lue sur l'emballage, saisie à l'impression) ; après décongélation : null = non applicable.
 */
export interface ProductInput {
  name: string
  allergens: Allergen[]
  storage: StorageMode
  shelf_life_opened_hours: number | null
  shelf_life_thawed_hours: number | null
  /** Lot 4 bis : traces (peut en contenir), disjointes de `allergens`. */
  may_contain: Allergen[]
  /** Lot 4 bis : température à cœur minimale à la cuisson / remise en température (°C), null = seuil générique. */
  cook_min_c: number | null
}

/** Recette saisie par le gérant (lot 4 bis : préparation maison ou plat du menu). */
export interface RecipeInput {
  name: string
  kind: 'preparation' | 'menu_item'
  /** Rubrique du menu (0..40), null si aucune. */
  category: string | null
  ingredient_product_ids: string[]
  /** Préparations maison utilisées (sous-recettes), sans boucle. */
  ingredient_recipe_ids: string[]
  extra_allergens: Allergen[]
  may_contain: Allergen[]
  storage: StorageMode
  /** Préparation : 1..2160 h ; plat du menu : null. */
  shelf_life_hours: number | null
}

/** Tâche du plan de nettoyage saisie par le gérant (produit / méthode : null pour effacer). */
export interface CleaningTaskInput {
  name: string
  frequency: CleaningFrequency
  product: string | null
  method: string | null
}

/** Checklist saisie par le gérant : points ordonnés, `id` stable (slug unique [a-z0-9_-], 1..40). */
export interface ChecklistInput {
  name: string
  kind: Checklist['kind']
  items: ChecklistItem[]
}

/** Lot 7 : fiche d'un document (le fichier, lui, ne change jamais : nouvelle version = nouvelle fiche). */
export interface DocumentInput {
  title: string
  category: DocumentCategory
  /** AAAA-MM-JJ ou null. */
  issued_on: string | null
  /** AAAA-MM-JJ ou null : échéance (rappel avant expiration). */
  valid_until: string | null
  notes: string | null
}

/** Lot 7 : enregistrement du registre lu sur le serveur (tous appareils). */
export interface RegistryRecord extends HaccpRecord {
  server_time: string
  clock_suspect: boolean
  /** Non nul : contenu refusé par le serveur, stocké en quarantaine (hors registre affiché). */
  quarantine_reason: string | null
}

/** Lot 7 : appareil enrôlé (nom affiché dans le registre). */
export interface ManagedDevice {
  id: string
  name: string
  revoked_at: string | null
}

export type ManagerErrorCode =
  | 'network' // pas de réseau / serveur injoignable
  | 'already_bootstrapped' // 409 : un compte gérant existe déjà
  | 'rate_limited' // 429
  | 'invalid_credentials' // email ou mot de passe incorrect
  | 'unauthorized' // session absente ou expirée : se reconnecter
  | 'forbidden' // connecté, mais pas gérant
  | 'validation' // 400 : données refusées
  | 'server' // 5xx / réponse inattendue

/** Erreur lisible par l'utilisateur (`message` en français). */
export class ManagerError extends Error {
  readonly code: ManagerErrorCode
  readonly status: number | null
  constructor(code: ManagerErrorCode, message: string, status: number | null = null) {
    super(message)
    this.name = 'ManagerError'
    this.code = code
    this.status = status
  }
}

export function isManagerError(e: unknown, code?: ManagerErrorCode): e is ManagerError {
  return e instanceof ManagerError && (code === undefined || e.code === code)
}

/** Message affichable pour n'importe quelle erreur. */
export function errorText(e: unknown, fallback = 'Une erreur est survenue. Réessayez.'): string {
  if (e instanceof ManagerError) return e.message
  if (e instanceof Error && e.message) return e.message
  return fallback
}

export const MESSAGES = {
  network: 'Serveur injoignable. Vérifiez la connexion Internet et réessayez.',
  already_bootstrapped: 'Un compte gérant existe déjà pour cet établissement. Connectez-vous avec son email et son mot de passe.',
  rate_limited: 'Trop de tentatives. Patientez quelques minutes avant de réessayer.',
  invalid_credentials: 'Email ou mot de passe incorrect.',
  unauthorized: 'Votre session gérant a expiré. Saisissez à nouveau votre mot de passe.',
  forbidden: 'Ce compte n’est pas un compte gérant.',
  server: 'Le serveur a rencontré un problème. Réessayez dans un instant.',
} as const

export interface ManagerApi {
  /** 'mock' : serveur simulé en mémoire (développement, démo, tests). */
  readonly mode: 'supabase' | 'mock'

  // Premier lancement
  getBootstrapStatus(): Promise<BootstrapStatus>
  /** Crée le tout premier compte gérant (l'inscription est ensuite fermée définitivement). */
  bootstrap(input: BootstrapInput): Promise<{ staff_id: string }>

  // Session gérant (email + mot de passe)
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  /** Email du gérant si une session valide (ou renouvelable) existe, sinon null. */
  sessionEmail(): Promise<string | null>
  /**
   * Mot de passe oublié : envoie un e-mail avec un lien pour en choisir un nouveau. Même réponse que
   * l'adresse soit connue ou non (on ne révèle pas quels comptes existent).
   */
  requestPasswordReset(email: string): Promise<void>
  /** Après ouverture du lien reçu par e-mail (session de récupération active) : enregistre le nouveau mot de passe. */
  completePasswordReset(newPassword: string): Promise<void>

  /** Crée un appareil côté serveur (session gérant requise). À passer ensuite à core.enrollDevice. */
  enrollDevice(name: string): Promise<DeviceEnrollResponse>

  // Équipements (pas de suppression : active=false)
  listEquipment(): Promise<Equipment[]> // actifs ET retirés
  addEquipment(input: { name: string; kind: EquipmentKind }): Promise<Equipment>
  updateEquipment(id: string, patch: { name?: string; active?: boolean }): Promise<Equipment>

  // Seuils (un par équipement et type de contrôle)
  listThresholds(): Promise<Threshold[]>
  saveThreshold(input: ThresholdInput): Promise<Threshold>

  // Équipe
  listStaff(): Promise<ManagedStaff[]> // actifs ET désactivés
  addStaff(input: { display_name: string; role: StaffRole; pin_salt: string; pin_hash: string }): Promise<ManagedStaff>
  updateStaff(id: string, patch: { display_name?: string; active?: boolean; pin_salt?: string; pin_hash?: string; privacy_notice_on?: string | null }): Promise<ManagedStaff>
  /**
   * Lot 8 (RGPD) : efface les données personnelles d'un ancien équipier désactivé (RPC `staff_forget`) :
   * nom remplacé par « Ancien équipier n° N », PIN inutilisable, nom retiré du journal. Ses saisies restent.
   */
  forgetStaff(id: string): Promise<ManagedStaff>
  /** Lot 8 : toutes les saisies du registre signées par ce membre (droit d'accès), quarantaine comprise. */
  listStaffRecords(staffId: string): Promise<RegistryRecord[]>
  /** Lot 8 : historique de la fiche (création, PIN changé, désactivation…), du plus ancien au plus récent. */
  listStaffAudit(staffId: string): Promise<StaffAuditEntry[]>

  // Réglages
  getSettings(): Promise<ManagerSettings>
  saveSettings(patch: Partial<ManagerSettings>): Promise<ManagerSettings>

  // Fournisseurs (lot 3, table `suppliers`, RLS gérant ; jamais supprimés : active=false)
  listSuppliers(): Promise<Supplier[]> // actifs ET désactivés, triés par nom
  addSupplier(input: SupplierInput): Promise<Supplier>
  updateSupplier(id: string, patch: Partial<SupplierInput> & { active?: boolean }): Promise<Supplier>

  // Produits et recettes (lot 4, tables `products` / `recipes`, RLS gérant ; jamais supprimés : active=false)
  listProducts(): Promise<Product[]> // actifs ET désactivés, triés par nom
  addProduct(input: ProductInput): Promise<Product>
  updateProduct(id: string, patch: Partial<ProductInput> & { active?: boolean }): Promise<Product>
  listRecipes(): Promise<Recipe[]> // actives ET désactivées, triées par nom
  addRecipe(input: RecipeInput): Promise<Recipe>
  updateRecipe(id: string, patch: Partial<RecipeInput> & { active?: boolean }): Promise<Recipe>

  // Plan de nettoyage et checklists (lot 5, tables `cleaning_tasks` / `checklists`, RLS gérant ; jamais supprimés : active=false)
  listCleaningTasks(): Promise<CleaningTask[]> // actives ET désactivées, triées par nom
  addCleaningTask(input: CleaningTaskInput): Promise<CleaningTask>
  updateCleaningTask(id: string, patch: Partial<CleaningTaskInput> & { active?: boolean }): Promise<CleaningTask>
  listChecklists(): Promise<Checklist[]> // actives ET désactivées, triées par nom
  addChecklist(input: ChecklistInput): Promise<Checklist>
  updateChecklist(id: string, patch: Partial<ChecklistInput> & { active?: boolean }): Promise<Checklist>

  /**
   * Photo du bucket privé `photos` (lecture réservée au gérant connecté), pour afficher une photo
   * absente de l'appareil (prise sur un autre appareil, ou copie locale libérée).
   */
  downloadPhoto(path: string): Promise<Blob>

  // Lot 7 : documents (table `documents` + bucket privé `documents`, gérant seulement ; jamais supprimés : active=false)
  listDocuments(): Promise<DocumentRef[]> // actifs ET archivés, du plus récent au plus ancien
  /**
   * Dépose le fichier (PDF, JPEG, PNG ou WebP, ≤ 10 Mo) sous un nom neuf `<uuid>.<ext>` sans jamais écraser
   * (upsert: false), PUIS crée la fiche. Si la fiche est refusée, le fichier déposé reste orphelin (inoffensif).
   */
  addDocument(file: Blob, input: DocumentInput): Promise<DocumentRef>
  /** Modifie la fiche (titre, catégorie, dates, notes) ou l'archive (active=false). Le fichier ne change jamais. */
  updateDocument(id: string, patch: Partial<DocumentInput> & { active?: boolean }): Promise<DocumentRef>
  downloadDocument(doc: Pick<DocumentRef, 'file_path' | 'mime_type'>): Promise<Blob>

  // Lot 7 : mode Contrôle
  /**
   * Registre du serveur (tous appareils) : au moins les enregistrements dont `device_time` est dans [from, to],
   * les corrections et actions correctives postérieures (elles peuvent viser un enregistrement de la période)
   * et les originaux visés par ces corrections. Quarantaine comprise (`quarantine_reason` non nul).
   */
  listRegistry(range: { from: string; to: string; types?: readonly RecordType[] }): Promise<RegistryRecord[]>
  /** Lot 10 : tableau des allergènes publié (QR code), null s'il n'a jamais été publié. */
  getAllergenBoard?(): Promise<PublishedAllergenBoard | null>
  /** Lot 10 : publie (remplace) le tableau des allergènes lu par les clients. */
  publishAllergenBoard?(data: AllergenBoardData): Promise<PublishedAllergenBoard>
  listDevices(): Promise<ManagedDevice[]>
  /** Vérification de la chaîne de hachage de tout le registre (Edge Function `verify-integrity`, journalisée). */
  verifyIntegrity(): Promise<IntegrityReport>
}
