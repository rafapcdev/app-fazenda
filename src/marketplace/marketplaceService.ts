import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../../firebase/firebaseConfig";
import {
  buildAnonymizedHealthSummary,
  evaluateAnimalMarketplaceEligibility,
  extractCityStateFromAddress,
} from "./eligibility";
import type {
  ListingStatus,
  MarketplaceCategory,
  MarketplaceFilters,
  MarketplaceListing,
} from "./types";

const COLLECTION_NAME = "marketplaceListings";

function cleanDigits(val?: string | null): string {
  return String(val || "").replace(/\D/g, "");
}

function makeListingId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Publica um animal (validado pelo Prontuário) ou derivado/insumo na vitrine unificada.
 */
export async function publishMarketplaceListing(
  uid: string,
  input: {
    farm: Record<string, any>;
    category: MarketplaceCategory;
    title: string;
    description?: string;
    priceBrl: number | string;
    unitLabel?: string;
    acceptsMumbuca: boolean;
    city?: string;
    state?: string;
    whatsapp?: string;
    photoUri?: string | null;
    animal?: Record<string, any> | null;
    vetCrmvNumber?: string;
  }
): Promise<MarketplaceListing> {
  if (!uid) {
    throw new Error("Entre na sua conta para publicar no Mercado FarmCare.");
  }

  const price = parseFloat(String(input.priceBrl || "0").replace(",", "."));
  if (!Number.isFinite(price) || price < 0) {
    throw new Error("Informe um preço válido em R$.");
  }

  const title = String(input.title || "").trim();
  if (title.length < 2) {
    throw new Error("Informe um título descritivo para o anúncio.");
  }

  const farmId = String(input.farm?.id || "").trim();
  const farmName = String(input.farm?.nome || "Criadouro FarmCare").trim();
  if (!farmId) {
    throw new Error("Criadouro inválido para publicação.");
  }

  const parsedAddr = extractCityStateFromAddress(input.farm?.endereco);
  const city = String(input.city || parsedAddr.city || "Maricá").trim();
  const state = String(input.state || parsedAddr.state || "").trim().toUpperCase();
  const whatsapp = cleanDigits(input.whatsapp || input.farm?.telefone);

  let trustTier: MarketplaceListing["trustTier"] = "basic";
  let guaranteeWindowDays = 3;
  let healthSummary: MarketplaceListing["healthSummary"] = null;
  let species: string | null = null;
  let breed: string | null = null;
  let sourceAnimalId: string | null = null;
  let photoUri = input.photoUri || null;

  if (input.category === "animal") {
    const check = evaluateAnimalMarketplaceEligibility(input.animal, {
      vetCrmvNumber: input.vetCrmvNumber,
    });
    if (!check.eligible) {
      throw new Error(check.blockingReasons[0]);
    }
    trustTier = check.trustTier || "basic";
    guaranteeWindowDays = check.guaranteeWindowDays;
    healthSummary = buildAnonymizedHealthSummary(input.animal!, input.vetCrmvNumber);
    species = String(input.animal?.especie || "").toLowerCase();
    breed = String(input.animal?.raca || "").trim() || null;
    sourceAnimalId = String(input.animal?.id || "").trim() || null;
    photoUri = photoUri || input.animal?.fotoUri || null;
  }

  const now = new Date().toISOString();
  const id =
    input.category === "animal" && sourceAnimalId
      ? `animal_${farmId}_${sourceAnimalId}`
      : makeListingId("prod");

  const listing: MarketplaceListing = {
    id,
    ownerId: uid,
    farmId,
    farmName,
    category: input.category,
    title: title.slice(0, 160),
    description: String(input.description || "").trim().slice(0, 1200),
    priceBrl: Number(price.toFixed(2)),
    unitLabel: String(
      input.unitLabel || (input.category === "animal" ? "unid." : "item")
    )
      .trim()
      .slice(0, 40),
    species,
    breed,
    sourceAnimalId,
    photoUri,
    acceptsMumbuca: Boolean(input.acceptsMumbuca),
    trustTier,
    guaranteeWindowDays,
    healthSummary,
    city: city.slice(0, 120),
    state: state.slice(0, 10),
    whatsapp: whatsapp.slice(0, 30),
    status: "active",
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(db, COLLECTION_NAME, id), listing);
  return listing;
}

/**
 * Filtra e ordena anúncios em memória (Selo Ouro CRMV primeiro, depois mais recentes).
 */
export function filterAndSortListings(
  listings: MarketplaceListing[],
  filters: MarketplaceFilters = {}
): MarketplaceListing[] {
  const q = String(filters.query || "").trim().toLowerCase();
  const cityFilter = String(filters.city || "").trim().toLowerCase();

  return [...listings]
    .filter((item) => {
      if (filters.category && filters.category !== "todos") {
        if (item.category !== filters.category) return false;
      }
      if (filters.onlyMumbuca && !item.acceptsMumbuca) {
        return false;
      }
      if (cityFilter && cityFilter !== "todas") {
        if (!String(item.city || "").toLowerCase().includes(cityFilter)) {
          return false;
        }
      }
      if (!q) return true;
      return (
        String(item.title || "").toLowerCase().includes(q) ||
        String(item.description || "").toLowerCase().includes(q) ||
        String(item.farmName || "").toLowerCase().includes(q) ||
        String(item.breed || "").toLowerCase().includes(q) ||
        String(item.species || "").toLowerCase().includes(q) ||
        String(item.city || "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (a.trustTier !== b.trustTier) {
        return a.trustTier === "gold_crmv" ? -1 : 1;
      }
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });
}

export async function listActiveMarketplaceListings(
  filters: MarketplaceFilters = {}
): Promise<MarketplaceListing[]> {
  const snap = await getDocs(
    query(collection(db, COLLECTION_NAME), where("status", "==", "active"))
  );
  const raw = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as MarketplaceListing[];
  return filterAndSortListings(raw, filters);
}

export async function listSellerMarketplaceListings(
  uid: string
): Promise<MarketplaceListing[]> {
  if (!uid) return [];
  const snap = await getDocs(
    query(collection(db, COLLECTION_NAME), where("ownerId", "==", uid))
  );
  const raw = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as MarketplaceListing[];
  return raw.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
}

export async function updateMarketplaceListingStatus(
  listingId: string,
  status: ListingStatus
): Promise<void> {
  await updateDoc(doc(db, COLLECTION_NAME, listingId), {
    status,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteMarketplaceListing(listingId: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTION_NAME, listingId));
}

export function buildMarketplaceWhatsAppMessage(
  listing: MarketplaceListing,
  preferMumbuca = false
): string {
  const priceFmt = `R$ ${(Number(listing.priceBrl) || 0).toFixed(2).replace(".", ",")}`;
  const lines = [
    `Olá! Vi seu anúncio no *Mercado FarmCare*:`,
    `• *${listing.title}* (${priceFmt} / ${listing.unitLabel || "unid."})`,
  ];

  if (listing.category === "animal" && listing.healthSummary) {
    lines.push(
      `• Prontuário Verificado (${
        listing.trustTier === "gold_crmv"
          ? `Selo Ouro CRMV ${listing.healthSummary.vetCrmvNumber || ""}`
          : "Selo Básico"
      }): ${listing.healthSummary.vaccinesAndMedsCount} registro(s) sanitário(s).`
    );
  }

  if (preferMumbuca && listing.acceptsMumbuca) {
    lines.push(
      "• Gostaria de combinar pagamento presencial com *Moeda Mumbuca (via Mumbuca Pay)* na entrega/retirada."
    );
  } else {
    lines.push("• Tenho interesse em fechar a compra/encomenda e combinar a entrega.");
  }

  return lines.join("\n");
}
