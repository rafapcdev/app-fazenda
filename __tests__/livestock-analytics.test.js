jest.mock("react-native", () => ({
    Platform: { OS: "android" },
    Alert: { alert: jest.fn() },
    Linking: { openURL: jest.fn(() => Promise.resolve()) },
}));

const {
    calculateAnimalGMD,
    calculateCriaIndicators,
    calculateRecriaEngordaIndicators,
    calculateManagerialMap,
    calculateReproductionReport,
    generateSisbovAnexo,
    buildCustomOperationalReport,
    weightToArrobas,
} = require("../functions/livestock");

describe("Indicadores Pecuários, Mapa Gerencial, SISBOV e Relatórios (functions/livestock.js)", () => {
    const sampleFarm = {
        id: "farm-1",
        nome: "Fazenda Santa Rita",
        proprietario: "Rafael",
        endereco: "Estrada Rural KM 8",
        areaHa: 100,
        precoArroba: 300,
        rendimentoCarcacaPct: 50,
    };

    const sampleAnimals = [
        {
            id: "a1",
            nome: "Bezerra 01",
            brinco: "001",
            sisbov: "105500000000001",
            especie: "bovino",
            sexo: "F",
            fase: "cria",
            pasto: "Pasto Maternidade",
            peso: 190,
            pesoNascimento: 36,
            pesoDesmama: 190,
            desmamado: true,
            dataNacimento: "2026-01-10",
            cio: false,
            prenha: false,
            inseminacao: [],
        },
        {
            id: "a2",
            nome: "Garrote 02",
            brinco: "002",
            sisbov: "105500000000002",
            especie: "bovino",
            sexo: "M",
            fase: "recria",
            pasto: "Pasto 02",
            peso: 360,
            pesagens: [
                { id: "p1", data: "2026-08-01", pesoKg: 300 },
                { id: "p2", data: "2026-10-01", pesoKg: 361 },
            ],
            cio: false,
            prenha: false,
            inseminacao: [],
        },
        {
            id: "a3",
            nome: "Boi 03",
            brinco: "003",
            sisbov: "105500000000003",
            especie: "bovino",
            sexo: "M",
            fase: "engorda",
            pasto: "Confinamento A",
            peso: 540,
            pesagens: [
                { id: "p3", data: "2026-09-01", pesoKg: 480 },
                { id: "p4", data: "2026-11-01", pesoKg: 541 },
            ],
            cio: false,
            prenha: false,
            inseminacao: [],
        },
        {
            id: "a4",
            nome: "Matriz 04",
            brinco: "004",
            especie: "bovino",
            sexo: "F",
            fase: "reproducao",
            pasto: "Pasto 01",
            peso: 450,
            cio: true,
            prenha: true,
            inseminacao: [
                {
                    id: "i1",
                    dataInseminacao: "2026-03-01",
                    dataPrevisaoParto: "2026-12-15",
                    tipoInseminacao: "IATF",
                    reprodutorUsado: "Touro Nelore PO",
                    resultado: "positiva",
                },
            ],
        },
    ];

    const sampleCosts = [
        { id: "c1", categoria: "nutricao", descricao: "Sal mineral", valor: 2000, data: "2026-11-01" },
        { id: "c2", categoria: "sanidade", descricao: "Vacinas", valor: 2000, data: "2026-11-10" },
    ];

    const sampleMovements = [
        {
            id: "m1",
            animalId: "a3",
            animalNome: "Boi 03",
            animalBrinco: "003",
            animalSisbov: "105500000000003",
            origem: "Pasto 02",
            destino: "Confinamento A",
            motivo: "Entrada em engorda",
            data: "2026-10-15",
        },
    ];

    it("calcula GMD diário e conversão em arrobas (@) corretamente", () => {
        expect(weightToArrobas(540, 50)).toBeCloseTo(18, 2);
        const gmd = calculateAnimalGMD(sampleAnimals[1]);
        expect(gmd).toBeCloseTo(1.0, 2); // +61 kg em 61 dias = 1,00 kg/dia
    });

    it("calcula indicadores da fase de cria e desempenho de recria/engorda", () => {
        const cria = calculateCriaIndicators(sampleAnimals);
        expect(cria.totalCria).toBe(1);
        expect(cria.totalDesmamados).toBe(1);
        expect(cria.taxaDesmama).toBe(100);
        expect(cria.pesoMedioNascimento).toBe(36);
        expect(cria.pesoMedioDesmama).toBe(190);

        const re = calculateRecriaEngordaIndicators(sampleAnimals, 50, 510);
        expect(re.totalRecria).toBe(1);
        expect(re.totalEngorda).toBe(1);
        expect(re.prontosParaAbate).toBe(1);
        expect(re.gmdMedioKgDia).toBeCloseTo(1.0, 2);
        expect(re.arrobasRecriaEngorda).toBeCloseTo(30, 2); // (360+540)*0.5/15 = 30@
    });

    it("calcula Mapa Gerencial da @, valor do rebanho, custo unitário e @/ha/ano", () => {
        const mapa = calculateManagerialMap({
            animals: sampleAnimals,
            precoArroba: 300,
            rendimentoCarcacaPct: 50,
            areaHa: 100,
            custos: sampleCosts,
        });

        // Peso vivo total = 190 + 360 + 540 + 450 = 1540 kg -> 50% = 770 kg -> /15 = 51.333@
        expect(mapa.pesoVivoTotalKg).toBe(1540);
        expect(mapa.totalArrobas).toBeCloseTo(51.333, 2);
        expect(mapa.valorTotalRebanho).toBeCloseTo(15400, 1);
        expect(mapa.custoOperacionalTotal).toBe(4000);
        expect(mapa.custoUnitarioPorAnimal).toBe(1000); // 4000 / 4
        expect(mapa.produtividadeArrobaHaAno).toBeCloseTo(0.5133, 3);
        expect(mapa.margemBrutaEstimada).toBeCloseTo(11400, 1);
    });

    it("gera relatório de reprodução com previsão de partos 30/60/90d e desempenho por reprodutor", () => {
        const refDate = new Date(2026, 10, 29); // 29/11/2026 -> parto 15/12/2026 está em 16 dias
        const repro = calculateReproductionReport(sampleAnimals, refDate);

        expect(repro.partos30d).toBe(1);
        expect(repro.partos60d).toBe(1);
        expect(repro.partos90d).toBe(1);
        expect(repro.desempenhoReprodutores).toHaveLength(1);
        expect(repro.desempenhoReprodutores[0].reprodutor).toBe("Touro Nelore PO");
        expect(repro.desempenhoReprodutores[0].taxaSucesso).toBe(100);
    });

    it("emite Anexos SISBOV (VII, VIII, IX) e relatório operacional customizado", () => {
        const anexoCsv = generateSisbovAnexo({
            anexoType: "anexo_vii",
            farm: sampleFarm,
            animals: sampleAnimals,
            format: "csv",
        });
        expect(anexoCsv).toContain("Codigo_SISBOV;Brinco_Manejo;Nome");
        expect(anexoCsv).toContain("105500000000001");

        const anexoMov = generateSisbovAnexo({
            anexoType: "anexo_ix",
            farm: sampleFarm,
            movimentacoes: sampleMovements,
            format: "texto",
        });
        expect(anexoMov).toContain("ANEXO IX SISBOV");
        expect(anexoMov).toContain("Confinamento A");

        const customReport = buildCustomOperationalReport({
            farm: sampleFarm,
            animals: sampleAnimals,
            movimentacoes: sampleMovements,
            custos: sampleCosts,
            sections: {
                plantel: true,
                cria: true,
                recriaEngorda: true,
                reproducao: true,
                mapaGerencial: true,
                movimentacoes: true,
            },
        });
        expect(customReport).toContain("Fazenda Santa Rita");
        expect(customReport).toContain("FASE DE CRIA");
        expect(customReport).toContain("RECRIA E ENGORDA");
        expect(customReport).toContain("MAPA GERENCIAL E CUSTOS");
        expect(customReport).toContain("Confinamento A");
    });
});
