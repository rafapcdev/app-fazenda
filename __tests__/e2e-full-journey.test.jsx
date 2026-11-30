import React from "react";
import { Alert, Share } from "react-native";
import renderer, { act } from "react-test-renderer";
import { DatabaseSync } from "node:sqlite";

jest.spyOn(Alert, "alert").mockImplementation((_title, _msg, buttons) => {
  const confirm = Array.isArray(buttons) ? buttons.find((b) => b.style === "destructive") : null;
  if (confirm?.onPress) confirm.onPress();
});
jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" });

jest.mock("react-native-get-random-values", () => ({}));
jest.mock("uuid", () => {
  let seq = 0;
  return {
    v4: () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`,
  };
});

jest.mock("@expo/vector-icons", () => ({
  Ionicons: "Ionicons",
}));

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useNavigation: () => ({ setOptions: jest.fn() }),
  useLocalSearchParams: () => ({ id: "farm-a" }),
}));

jest.mock("@react-native-picker/picker", () => {
  const ReactLib = require("react");
  const Picker = ({ children }) => ReactLib.createElement("Picker", null, children);
  Picker.Item = ({ label }) => ReactLib.createElement("PickerItem", { label });
  return { Picker };
});

jest.mock("react-native-chart-kit", () => ({
  BarChart: "BarChart",
  LineChart: "LineChart",
}));

jest.mock("../components/ui/MarketWeatherBar", () => () => null);

// Firestore in-memory para simular persistência real de ponta a ponta
const mockFirestoreStore = {
  "users/uid-e2e": {
    nome: "Produtor E2E",
    email: "produtor@fazenda.com.br",
    fazendas: [],
    animais: [],
  },
};

jest.mock("@/firebase/firebaseConfig", () => ({
  db: { __mock: true },
  auth: { currentUser: { uid: "uid-e2e", email: "produtor@fazenda.com.br" } },
}));

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { uid: "uid-e2e", email: "produtor@fazenda.com.br", displayName: "Produtor E2E" },
    loading: false,
    signIn: jest.fn(),
    signUp: jest.fn(),
    signOut: jest.fn(),
    resetPassword: jest.fn(),
  }),
}));

jest.mock("firebase/firestore", () => ({
  doc: (_db, col, id) => ({ path: `${col}/${id}` }),
  getDoc: async (ref) => ({
    exists: () => Boolean(mockFirestoreStore[ref.path]),
    data: () => mockFirestoreStore[ref.path],
  }),
  setDoc: async (ref, data) => {
    mockFirestoreStore[ref.path] = { ...data };
  },
  updateDoc: async (ref, patch) => {
    const current = mockFirestoreStore[ref.path] || {};
    const next = { ...current };
    for (const [k, v] of Object.entries(patch)) {
      if (v && v.__arrayUnion) {
        next[k] = [...(current[k] || []), v.__arrayUnion];
      } else {
        next[k] = v;
      }
    }
    mockFirestoreStore[ref.path] = next;
  },
  arrayUnion: (val) => ({ __arrayUnion: val }),
}));

import { runLocalMigrations } from "../src/offline/migrations";
import { OfflineRepository } from "../src/offline/outboxRepository";
import { FirestoreSyncEngine } from "../src/offline/firestoreSyncEngine";
import { parseRfidTag, parseElectronicScalePayload, matchAnimalByTag } from "../src/hardware/fieldHardware";
import {
  getBirthEstimate,
  parseAnimalToSubmit,
  isValidEmailFormat,
} from "../functions/app";
import {
  calculateCriaIndicators,
  calculateRecriaEngordaIndicators,
  calculateManagerialMap,
  calculateReproductionReport,
  generateSisbovAnexo,
  buildCustomOperationalReport,
} from "../functions/livestock";
import {
  PROTOCOLO_TEMPLATES,
  buildProtocolExecution,
  executeProtocolStep,
  applyAutomaticStockDeduction,
} from "../functions/inventoryProtocols";
import {
  parseBosVoiceCommand,
  calculatePaddockStockingMap,
  buildAnimalWeightEvolution,
} from "../functions/fieldOperations";
import MetricsRoute from "../components/routes/MetricsRoute";
import ManagerialRoute from "../components/routes/ManagerialRoute";
import ReportsRoute from "../components/routes/ReportsRoute";
import FieldMapRoute from "../components/routes/FieldMapRoute";
import InventoryProtocolsRoute from "../components/routes/InventoryProtocolsRoute";
import AnimalDetailModal from "../components/AnimalDetailModal";

function createRealSqliteExecutor() {
  const raw = new DatabaseSync(":memory:");
  return {
    async execAsync(sql) {
      raw.exec(sql);
    },
    async runAsync(sql, params = []) {
      return raw.prepare(sql).run(...params);
    },
    async getAllAsync(sql, params = []) {
      return raw.prepare(sql).all(...params);
    },
    async getFirstAsync(sql, params = []) {
      return raw.prepare(sql).get(...params) ?? null;
    },
    async withTransactionAsync(fn) {
      raw.exec("BEGIN");
      try {
        const res = await fn();
        raw.exec("COMMIT");
        return res;
      } catch (err) {
        raw.exec("ROLLBACK");
        throw err;
      }
    },
  };
}

describe("E2E — Jornada Completa FarmCare (Campo, Gestão, Hardware, Offline e UI)", () => {
  it("executa fluxo ponta a ponta completo sem perda de dados e renderiza todas as telas principais", async () => {
    // =========================================================================
    // 1. VALIDAÇÃO DE CONTA + CADASTRO DE 2 FAZENDAS + ANIMAIS MULTI-ESPÉCIES
    // =========================================================================
    expect(isValidEmailFormat("produtor@fazenda.com.br")).toBe(true);

    const farmA = {
      id: "farm-a",
      nome: "Fazenda Alvorada",
      proprietario: "Rafael",
      endereco: "GO-060 KM 18",
      email: "contato@alvorada.com.br",
      telefone: "62999991111",
      areaHa: 80,
      precoArroba: 335,
      rendimentoCarcacaPct: 50,
      pastos: [
        { id: "p1", nome: "Pasto 01", areaHa: 20, forrageira: "Braquiária" },
        { id: "p2", nome: "Confinamento A", areaHa: 2, forrageira: "Cocho" },
      ],
      estoque: [
        {
          id: "med-benz",
          nome: "Benzoato de Estradiol",
          categoria: "medicamento",
          unidade: "mL",
          quantidade: 20,
          estoqueMinimo: 4,
        },
        {
          id: "sem-nelore",
          nome: "Sêmen Nelore PO",
          categoria: "reprodutivo",
          unidade: "doses",
          quantidade: 5,
          estoqueMinimo: 3,
        },
      ],
      estoqueLogs: [],
      execucoesProtocolo: [],
      movimentacoes: [],
      custos: [
        { id: "c1", categoria: "nutricao", descricao: "Sal mineral", valor: 3200, data: "2026-11-01" },
        { id: "c2", categoria: "sanidade", descricao: "Vacinação", valor: 1800, data: "2026-11-10" },
      ],
      mortes: [],
      nutricoes: [],
      observacoesCampo: [],
    };

    const farmB = {
      id: "farm-b",
      nome: "Fazenda Retiro",
      proprietario: "Rafael",
      endereco: "GO-070 KM 40",
      email: "retiro@fazenda.com.br",
      telefone: "62988882222",
      areaHa: 50,
      precoArroba: 335,
      rendimentoCarcacaPct: 50,
    };

    const vacaA = {
      ...parseAnimalToSubmit({
        nome: "Mimosa",
        especie: "bovino",
        sexo: "F",
        fase: "reproducao",
        pasto: "Pasto 01",
        brinco: "BR-101",
        sisbov: "105500000000101",
        raca: "Nelore",
        peso: "460",
        dataNacimento: new Date(2022, 3, 10),
        cio: true,
        dataCio: new Date(2026, 10, 1),
        prenha: true,
        dataPrenha: new Date(2026, 10, 10),
      }),
      id: "an-1",
      farmId: "farm-a",
      pesagens: [
        { id: "w1", data: "2026-09-01", pesoKg: 420 },
        { id: "w2", data: "2026-11-01", pesoKg: 460 },
      ],
      inseminacao: [
        {
          id: "ins-1",
          dataInseminacao: "2026-03-05",
          dataConfirmacao: "2026-04-10",
          dataPrevisaoParto: "2026-12-15",
          tipoInseminacao: "IATF",
          reprodutorUsado: "Touro Nelore PO",
          resultado: "positiva",
        },
      ],
    };

    const porcaA = {
      ...parseAnimalToSubmit({
        nome: "Estrela",
        especie: "suino",
        sexo: "F",
        fase: "engorda",
        pasto: "Confinamento A",
        brinco: "SU-202",
        peso: "170",
        dataNacimento: new Date(2024, 1, 15),
        cio: false,
        prenha: false,
      }),
      id: "an-2",
      farmId: "farm-a",
    };

    const boiB = {
      ...parseAnimalToSubmit({
        nome: "Trovão (Fazenda B)",
        especie: "bovino",
        sexo: "M",
        fase: "engorda",
        pasto: "Pasto Único",
        brinco: "BR-999",
        peso: "530",
        dataNacimento: new Date(2023, 5, 1),
      }),
      id: "an-b1",
      farmId: "farm-b",
    };

    // Verifica previsão de parto por espécie (bovino 285d vs suíno 114d)
    expect(getBirthEstimate(new Date(2026, 0, 1), true, "bovino")).toBe("13/10/2026");
    expect(getBirthEstimate(new Date(2026, 0, 1), true, "suino")).toBe("25/04/2026");

    // =========================================================================
    // 2. COMANDO DE VOZ BOS → NASCIMENTO + NUTRIÇÃO + MORTE
    // =========================================================================
    const bosNasc = parseBosVoiceCommand("Nascimento fêmea brinco 405 peso 36 kg no Pasto 01");
    expect(bosNasc.intent).toBe("nascimento");
    const criaNova = {
      ...parseAnimalToSubmit({
        nome: bosNasc.data.nome,
        brinco: bosNasc.data.brinco,
        especie: bosNasc.data.especie,
        sexo: bosNasc.data.sexo,
        fase: "cria",
        pasto: bosNasc.data.pasto,
        peso: String(bosNasc.data.peso),
        pesoNascimento: String(bosNasc.data.peso),
        pesoDesmama: "185",
        desmamado: true,
        dataNacimento: new Date(2026, 10, 29),
      }),
      id: "an-3",
      farmId: "farm-a",
      geo: { lat: -16.68689, lng: -49.26479, accuracy: 8, capturedAt: "2026-11-29T12:00:00Z" },
    };

    // =========================================================================
    // 3. HARDWARE DE CURRAL: BASTÃO RFID + BALANÇA ELETRÔNICA → EVOLUÇÃO DE PESO
    // =========================================================================
    const farmAAnimals = [vacaA, porcaA, criaNova];
    const tagMatch = matchAnimalByTag(farmAAnimals, "105 500000000101");
    expect(tagMatch.reading.format).toBe("SISBOV_15");
    expect(tagMatch.animal?.id).toBe("an-1");

    const scaleRead = parseElectronicScalePayload("ST,GS,+00490.5kg");
    expect(scaleRead.stable).toBe(true);
    expect(scaleRead.weightKg).toBe(490.5);

    vacaA.peso = scaleRead.weightKg;
    vacaA.pesagens.push({ id: "w3", data: "2026-11-29", pesoKg: scaleRead.weightKg });

    const weightSeries = buildAnimalWeightEvolution(vacaA);
    expect(weightSeries.weights).toEqual([420, 460, 490.5]);
    expect(weightSeries.totalGainKg).toBe(70.5);

    // =========================================================================
    // 4. PROTOCOLO REPRODUTIVO + SAÍDA AUTOMÁTICA DE MEDICAMENTO E SÊMEN
    // =========================================================================
    const protoTemplate = {
      ...PROTOCOLO_TEMPLATES[0],
      etapas: PROTOCOLO_TEMPLATES[0].etapas.map((e, idx) => ({
        ...e,
        itemEstoqueId: idx === 0 ? "med-benz" : idx === 2 ? "sem-nelore" : "",
        quantidadeDose: idx === 0 ? 2 : idx === 2 ? 1 : 0,
      })),
    };

    let execution = buildProtocolExecution({
      id: "exec-e2e",
      protocolo: protoTemplate,
      animalIds: [vacaA.id, porcaA.id],
      animalNomes: [vacaA.nome, porcaA.nome],
      dataInicio: new Date(2026, 10, 29),
    });

    const d0Res = executeProtocolStep({
      execution,
      etapaId: execution.etapas[0].id,
      estoque: farmA.estoque,
    });
    expect(d0Res.ok).toBe(true);
    farmA.estoque = d0Res.estoque;
    farmA.estoqueLogs.unshift(d0Res.log);
    execution = d0Res.execution;
    expect(farmA.estoque.find((i) => i.id === "med-benz").quantidade).toBe(16); // 20 - (2*2)

    const iaRes = executeProtocolStep({
      execution,
      etapaId: execution.etapas[2].id,
      estoque: farmA.estoque,
    });
    expect(iaRes.ok).toBe(true);
    farmA.estoque = iaRes.estoque;
    farmA.estoqueLogs.unshift(iaRes.log);
    farmA.execucoesProtocolo.unshift(iaRes.execution);
    expect(farmA.estoque.find((i) => i.id === "sem-nelore").quantidade).toBe(3); // 5 - (1*2)
    expect(iaRes.lowStockWarning).toContain("estoque baixo");

    // Saída automática adicional na inseminação avulsa
    const avulsa = applyAutomaticStockDeduction({
      estoque: farmA.estoque,
      itemId: "sem-nelore",
      quantidade: 1,
      motivo: "Inseminação avulsa",
      animalNome: vacaA.nome,
    });
    expect(avulsa.ok).toBe(true);
    farmA.estoque = avulsa.estoque;
    expect(farmA.estoque.find((i) => i.id === "sem-nelore").quantidade).toBe(2);

    // =========================================================================
    // 5. MAPA DE LOTAÇÃO + MOVIMENTAÇÃO + MORTE + MAPA GERENCIAL + SISBOV
    // =========================================================================
    // Registra morte em porcaA -> sai do plantel ativo e vai para o histórico de mortes
    porcaA.status = "obito";
    farmA.mortes.push({
      id: "morte-1",
      animalId: porcaA.id,
      animalNome: porcaA.nome,
      causa: "Doença / Infecção",
      pasto: porcaA.pasto,
      data: "2026-11-29",
    });

    const activeFarmA = farmAAnimals.filter((a) => a.status !== "obito");
    expect(activeFarmA).toHaveLength(2); // vacaA + criaNova (porcaA excluída!)

    const stocking = calculatePaddockStockingMap({
      animals: activeFarmA,
      paddocks: farmA.pastos,
      farmAreaHa: farmA.areaHa,
    });
    const pasto1 = stocking.find((p) => p.nome === "Pasto 01");
    expect(pasto1.cabecas).toBe(2);
    expect(pasto1.statusLotacao).toBe("ideal");

    const criaStats = calculateCriaIndicators(activeFarmA);
    expect(criaStats.totalCria).toBe(1);
    expect(criaStats.taxaDesmama).toBe(100);

    const recriaEng = calculateRecriaEngordaIndicators([boiB], 50, 510);
    expect(recriaEng.prontosParaAbate).toBe(1);

    const mapa = calculateManagerialMap({
      animals: activeFarmA,
      precoArroba: farmA.precoArroba,
      rendimentoCarcacaPct: farmA.rendimentoCarcacaPct,
      areaHa: farmA.areaHa,
      custos: farmA.custos,
    });
    expect(mapa.valorTotalRebanho).toBeGreaterThan(0);
    expect(mapa.custoOperacionalTotal).toBe(5000);
    expect(mapa.custoUnitarioPorAnimal).toBe(2500);
    expect(mapa.produtividadeArrobaHaAno).toBeGreaterThan(0);

    const reproReport = calculateReproductionReport(activeFarmA, new Date(2026, 10, 29));
    expect(reproReport.partos30d).toBe(1);

    const sisbovCsv = generateSisbovAnexo({
      anexoType: "anexo_vii",
      farm: farmA,
      animals: activeFarmA,
      format: "csv",
    });
    expect(sisbovCsv).toContain("105500000000101");

    const customReport = buildCustomOperationalReport({
      farm: farmA,
      animals: activeFarmA,
      movimentacoes: farmA.movimentacoes,
      custos: farmA.custos,
    });
    expect(customReport).toContain("Fazenda Alvorada");
    expect(customReport).toContain("MAPA GERENCIAL E CUSTOS");

    // =========================================================================
    // 6. OFFLINE-FIRST SQLITE REAL (v1..v5) + QUEDA DE REDE + SYNC COMPLETO
    // =========================================================================
    const sqliteDb = createRealSqliteExecutor();
    await runLocalMigrations(sqliteDb);
    const offlineRepo = new OfflineRepository(sqliteDb);

    const { farm: offFarm } = await offlineRepo.upsertFarm("uid-e2e", {
      nome: farmA.nome,
      proprietario: farmA.proprietario,
      endereco: farmA.endereco,
      email: farmA.email,
      telefone: farmA.telefone,
    });

    await offlineRepo.upsertAnimal("uid-e2e", {
      farmId: offFarm.id,
      especie: "bovino",
      sexo: "F",
      brinco: "BR-101",
      nome: "Mimosa",
      raca: "Nelore",
      dataNascimento: "2022-04-10",
      pesoKg: 490.5,
      obs: "",
      gestacaoDiasCustom: null,
      cio: true,
      dataCio: "2026-11-01",
      prenha: true,
      dataPrenha: "2026-11-10",
    });

    let failNetwork = true;
    const syncedMutations = [];
    const syncEngine = new FirestoreSyncEngine(offlineRepo, {
      async pushMutation(_uid, mutation) {
        if (failNetwork) throw new Error("OFFLINE_NO_SIGNAL");
        syncedMutations.push(mutation);
      },
      async pullChanges() {
        return { farms: [], animals: [], inseminations: [] };
      },
    });

    // Offline: nada se perde e logout fica bloqueado
    const offlineAttempt = await syncEngine.syncNow("uid-e2e");
    expect(offlineAttempt.status).toBe("offline");
    expect(offlineAttempt.remainingPendingCount).toBe(2);
    expect((await syncEngine.canSafelySignOut("uid-e2e")).allowed).toBe(false);

    // Online: envia todas as pendências e libera logout
    failNetwork = false;
    const onlineAttempt = await syncEngine.syncNow("uid-e2e");
    expect(onlineAttempt.status).toBe("synced");
    expect(onlineAttempt.pushedCount).toBe(2);
    expect(syncedMutations).toHaveLength(2);
    expect((await syncEngine.canSafelySignOut("uid-e2e")).allowed).toBe(true);

    // =========================================================================
    // 7. RENDERIZAÇÃO E2E DOS COMPONENTES DE TELA PRINCIPAIS (ZERO CRASH)
    // =========================================================================
    let mTree;
    let gTree;
    let rTree;
    let fTree;
    let pTree;
    let dTree;

    act(() => {
      mTree = renderer.create(<MetricsRoute filteredAnimals={activeFarmA} farm={farmA} />);
      gTree = renderer.create(
        <ManagerialRoute farmId="farm-a" farm={farmA} filteredAnimals={activeFarmA} />
      );
      rTree = renderer.create(<ReportsRoute farm={farmA} filteredAnimals={activeFarmA} />);
      fTree = renderer.create(
        <FieldMapRoute
          farmId="farm-a"
          farm={farmA}
          filteredAnimals={farmAAnimals}
          setFilteredAnimals={jest.fn()}
        />
      );
      pTree = renderer.create(
        <InventoryProtocolsRoute
          farmId="farm-a"
          farm={farmA}
          filteredAnimals={activeFarmA}
          setFilteredAnimals={jest.fn()}
        />
      );
      dTree = renderer.create(
        <AnimalDetailModal animal={vacaA} visible={true} onClose={jest.fn()} farmNotes={[]} />
      );
    });

    expect(mTree.toJSON()).toBeTruthy();
    expect(gTree.toJSON()).toBeTruthy();
    expect(rTree.toJSON()).toBeTruthy();
    expect(fTree.toJSON()).toBeTruthy();
    expect(pTree.toJSON()).toBeTruthy();
    expect(dTree.toJSON()).toBeTruthy();
  });
});
