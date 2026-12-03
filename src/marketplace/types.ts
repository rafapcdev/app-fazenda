export type MarketplaceCategory = "animal" | "derivado" | "insumo";
export type TrustTier = "basic" | "gold_crmv";
export type ListingStatus = "active" | "paused" | "sold";

export interface AnimalHealthSummary {
  speciesLabel: string;
  breed: string;
  ageDays: number | null;
  emsCode?: string;
  vaccinesAndMedsCount: number;
  curedDiseasesCount: number;
  aiAnalysesCount: number;
  hasVetCertificate: boolean;
  vetCrmvNumber?: string;
  requiresGtaNotice: boolean;
}

export interface MarketplaceListing {
  id: string;
  ownerId: string;
  farmId: string;
  farmName: string;
  category: MarketplaceCategory;
  title: string;
  description: string;
  priceBrl: number;
  unitLabel: string;
  species?: string | null;
  breed?: string | null;
  sourceAnimalId?: string | null;
  photoUri?: string | null;
  acceptsMumbuca: boolean;
  trustTier: TrustTier;
  guaranteeWindowDays: number;
  healthSummary?: AnimalHealthSummary | null;
  city: string;
  state: string;
  whatsapp: string;
  status: ListingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface EligibilityResult {
  eligible: boolean;
  trustTier: TrustTier | null;
  guaranteeWindowDays: number;
  requiresGtaNotice: boolean;
  blockingReasons: string[];
  warnings: string[];
}

export interface MarketplaceFilters {
  query?: string;
  category?: MarketplaceCategory | "todos";
  onlyMumbuca?: boolean;
  city?: string;
}
