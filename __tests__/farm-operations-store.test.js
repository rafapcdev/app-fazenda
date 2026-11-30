jest.mock("react-native", () => ({
  Platform: { OS: "android" },
  Alert: { alert: jest.fn() },
  Linking: { openURL: jest.fn(() => Promise.resolve()) },
}));

const QRCode = require("qrcode");
const { getSpeciesInfo, getCriadouroTipoInfo, getBirthEstimate } = require("../functions/app");
const {
  createBatchRecord,
  summarizeBatches,
  createProductionRecord,
  summarizeProduction,
  createFarmStockItem,
  adjustFarmStock,
  getLowStockAlerts,
  createCustomerRecord,
  enrichCustomersWithOrders,
  createOrderRecord,
  calculateCommercialStats,
  buildPublicStorePayload,
  buildStoreUrl,
  buildWhatsAppOrderMessage,
} = require("../functions/farmOperations");

describe("Gestão Completa da Exploração: Lotes, Produção, Stocks, CRM, Vendas e Loja QR", () => {
  it("suporta novas espécies (patos 28d e abelhas/colmeias 21d) e novos criadouros (apiario, cunicultura)", () => {
    const base = new Date(2026, 0, 1);
    expect(getBirthEstimate(base, true, "pato")).toBe("29/01/2026"); // +28d
    expect(getBirthEstimate(base, true, "abelha")).toBe("22/01/2026"); // +21d
    expect(getSpeciesInfo("pato").breeds).toContain("Pequim");
    expect(getSpeciesInfo("abelha").breeds).toContain("Jataí (Sem Ferrão)");
    expect(getCriadouroTipoInfo("apiario").defaultSpecies).toBe("abelha");
    expect(getCriadouroTipoInfo("cunicultura").defaultSpecies).toBe("coelho");
  });

  it("gerencia lotes de criação (galinhas, patos, colmeias) e sumariza totais", () => {
    const lotes = [
      createBatchRecord({ nome: "Poedeiras Lote 01", especie: "ave", quantidade: 45 }),
      createBatchRecord({ nome: "Patos do Lago", especie: "pato", quantidade: 15 }),
      createBatchRecord({ nome: "Apiário Florada", especie: "abelha", quantidade: 12 }),
    ];

    expect(lotes[0].unidade).toBe("aves");
    expect(lotes[2].unidade).toBe("colmeias");

    const summary = summarizeBatches(lotes);
    expect(summary.totalLotesAtivos).toBe(3);
    expect(summary.totalUnidades).toBe(72);
    expect(summary.totalColmeias).toBe(12);
  });

  it("acompanha produção diária (ovos, leite, mel, ninhadas) com acumulado 7d/30d e valor estimado", () => {
    const today = new Date(2026, 10, 29);
    const fiveDaysAgo = new Date(2026, 10, 24);
    const registros = [
      createProductionRecord({
        tipo: "ovos",
        quantidade: 36,
        unidade: "unid.",
        data: today,
        valorUnitarioEstimado: 1.5,
      }),
      createProductionRecord({
        tipo: "ovos",
        quantidade: 24,
        unidade: "unid.",
        data: fiveDaysAgo,
        valorUnitarioEstimado: 1.5,
      }),
      createProductionRecord({
        tipo: "mel",
        quantidade: 8.5,
        unidade: "kg",
        data: today,
        valorUnitarioEstimado: 45,
      }),
    ];

    const summary = summarizeProduction(registros, today);
    expect(summary.registrosHoje).toBe(2);
    const ovos = summary.porTipo.find((p) => p.tipo === "ovos");
    expect(ovos.hoje).toBe(36);
    expect(ovos.ultimos7d).toBe(60);
    expect(summary.valorEstimado30d).toBeCloseTo(60 * 1.5 + 8.5 * 45, 2);
  });

  it("controla stocks de alimentos/embalagens e dispara alertas de limiar mínimo", () => {
    let stocks = [
      createFarmStockItem({
        nome: "Ração Postura",
        categoria: "alimentos",
        quantidade: 10,
        estoqueMinimo: 8,
        unidade: "kg",
      }),
      createFarmStockItem({
        nome: "Cartela 12 ovos",
        categoria: "embalagens",
        quantidade: 2,
        estoqueMinimo: 10,
        unidade: "unid.",
      }),
    ];

    stocks = adjustFarmStock(stocks, stocks[0].id, -10); // zera ração
    const alerts = getLowStockAlerts(stocks);
    expect(alerts).toHaveLength(2);
    expect(alerts.find((a) => a.nome === "Ração Postura").severidade).toBe("esgotado");
    expect(alerts.find((a) => a.nome === "Cartela 12 ovos").severidade).toBe("baixo");
  });

  it("enriquece mini-CRM de clientes e calcula volume de negócios e lucro estimado", () => {
    const cli = createCustomerRecord({
      nome: "Padaria Pão Quente",
      telefone: "11999990000",
      cidade: "Campinas",
    });

    const orders = [
      createOrderRecord({
        clienteId: cli.id,
        clienteNome: cli.nome,
        produtoNome: "Ovos Caipiras",
        quantidade: 20,
        unidade: "dúzia",
        precoUnitario: 18,
        statusPedido: "entregue",
        statusPagamento: "pago",
      }),
      createOrderRecord({
        clienteId: cli.id,
        clienteNome: cli.nome,
        produtoNome: "Mel Silvestre 500g",
        quantidade: 5,
        unidade: "pote",
        precoUnitario: 40,
        statusPedido: "pendente",
        statusPagamento: "pendente",
      }),
    ];

    const enriched = enrichCustomersWithOrders([cli], orders);
    expect(enriched[0].totalPedidos).toBe(2);
    expect(enriched[0].totalGasto).toBe(560);
    expect(enriched[0].fidelidade).toBe("VIP"); // >= R$ 500

    const stats = calculateCommercialStats({
      encomendas: orders,
      custos: [{ valor: 210 }],
      clientes: [cli],
    });

    expect(stats.volumeNegocios).toBe(560);
    expect(stats.totalRecebido).toBe(360);
    expect(stats.totalAReceber).toBe(200);
    expect(stats.lucroEstimado).toBe(350);
    expect(stats.margemLucroPct).toBeCloseTo(62.5, 1);
  });

  it("monta payload LGPD-safe da Loja Online Pública, URL, mensagem WhatsApp e matriz QR real", () => {
    const payload = buildPublicStorePayload({
      farm: {
        id: "farm-abc",
        nome: "Sítio Flor do Mel",
        tipoCriadouro: "apiario",
        endereco: "Atibaia - SP",
        telefone: "11988887777",
        email: "privado@dono.com.br", // não deve vazar para loja pública
      },
      ownerId: "uid-owner-1",
      lojaConfig: {
        ativa: true,
        produtos: [
          { nome: "Mel Silvestre 500g", preco: 42, unidade: "pote", disponivel: true },
        ],
      },
    });

    expect(payload.id).toBe("farm-abc");
    expect(payload.email).toBeUndefined(); // LGPD: e-mail privado não vaza
    expect(payload.produtos).toHaveLength(1);

    const url = buildStoreUrl("farm-abc", "https://farmcare.app");
    expect(url).toBe("https://farmcare.app/loja/farm-abc");

    const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
    expect(qr.modules.size).toBeGreaterThanOrEqual(21);

    const waMsg = buildWhatsAppOrderMessage({
      storeName: payload.nome,
      customerName: "Ana",
      cartItems: [{ nome: "Mel Silvestre 500g", quantidade: 2, preco: 42, unidade: "pote" }],
    });
    expect(waMsg).toContain("Sítio Flor do Mel");
    expect(waMsg).toContain("2x Mel Silvestre 500g");
    expect(waMsg).toContain("84,00");
  });
});
