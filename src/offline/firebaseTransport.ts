import { collection, doc, getDocs, query, setDoc, where, Firestore } from "firebase/firestore";
import { FirestoreSyncTransport } from "./firestoreSyncEngine";
import { CURRENT_SCHEMA_VERSION, OutboxMutation } from "./types";

/**
 * Transporte padrão que fala DIRETO com as subcoleções do Firebase Firestore
 * (zero servidor próprio, zero Redis):
 *   users/{uid}/farms/{farmId}
 *   users/{uid}/farms/{farmId}/animals/{animalId}
 *   users/{uid}/farms/{farmId}/animals/{animalId}/inseminations/{inseminationId}
 */
export function createFirebaseTransport(firestoreDb: Firestore): FirestoreSyncTransport {
  return {
    async pushMutation(userId: string, mutation: OutboxMutation): Promise<void> {
      const payload = mutation.payloadJson ? JSON.parse(mutation.payloadJson) : {};
      const nowIso = new Date().toISOString();

      const commonMeta = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        lastMutationId: mutation.mutationId,
        updatedAt: payload.updatedAt || mutation.clientTimestamp || nowIso,
        deletedAt: mutation.operation === "DELETE" ? payload.deletedAt || nowIso : null,
      };

      if (mutation.entityType === "farm") {
        const ref = doc(firestoreDb, "users", userId, "farms", mutation.entityId);
        await setDoc(
          ref,
          {
            ...payload,
            id: mutation.entityId,
            ownerId: userId,
            ...commonMeta,
          },
          { merge: true }
        );
        return;
      }

      if (mutation.entityType === "animal") {
        if (!payload.farmId) {
          throw new Error("farmId obrigatório para sincronizar animal");
        }
        const ref = doc(
          firestoreDb,
          "users",
          userId,
          "farms",
          String(payload.farmId),
          "animals",
          mutation.entityId
        );
        await setDoc(
          ref,
          {
            ...payload,
            id: mutation.entityId,
            ...commonMeta,
          },
          { merge: true }
        );
        return;
      }

      if (mutation.entityType === "insemination") {
        if (!payload.farmId || !payload.animalId) {
          throw new Error("farmId e animalId obrigatórios para sincronizar reprodução");
        }
        const ref = doc(
          firestoreDb,
          "users",
          userId,
          "farms",
          String(payload.farmId),
          "animals",
          String(payload.animalId),
          "inseminations",
          mutation.entityId
        );
        await setDoc(
          ref,
          {
            ...payload,
            id: mutation.entityId,
            ...commonMeta,
          },
          { merge: true }
        );
      }
    },

    async pullChanges(userId: string, sinceIso: string | null) {
      const farmsCol = collection(firestoreDb, "users", userId, "farms");
      const farmsQuery = sinceIso
        ? query(farmsCol, where("updatedAt", ">", sinceIso))
        : farmsCol;

      const farmSnap = await getDocs(farmsQuery);
      const farms = farmSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

      const allFarmsSnap = sinceIso ? await getDocs(farmsCol) : farmSnap;
      const animals: Array<Record<string, unknown>> = [];
      const inseminations: Array<Record<string, unknown>> = [];

      for (const farmDoc of allFarmsSnap.docs) {
        const animalsCol = collection(firestoreDb, "users", userId, "farms", farmDoc.id, "animals");
        const animalsQuery = sinceIso
          ? query(animalsCol, where("updatedAt", ">", sinceIso))
          : animalsCol;
        const animalSnap = await getDocs(animalsQuery);

        for (const aDoc of animalSnap.docs) {
          animals.push({ id: aDoc.id, farmId: farmDoc.id, ...aDoc.data() });
        }

        const allAnimalsSnap = sinceIso ? await getDocs(animalsCol) : animalSnap;
        for (const aDoc of allAnimalsSnap.docs) {
          const insCol = collection(
            firestoreDb,
            "users",
            userId,
            "farms",
            farmDoc.id,
            "animals",
            aDoc.id,
            "inseminations"
          );
          const insQuery = sinceIso ? query(insCol, where("updatedAt", ">", sinceIso)) : insCol;
          const insSnap = await getDocs(insQuery);
          for (const iDoc of insSnap.docs) {
            inseminations.push({
              id: iDoc.id,
              farmId: farmDoc.id,
              animalId: aDoc.id,
              ...iDoc.data(),
            });
          }
        }
      }

      return { farms, animals, inseminations };
    },
  };
}
