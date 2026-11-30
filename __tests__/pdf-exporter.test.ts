import {
  escapeHtml,
  buildPdfHtmlDocument,
  buildPdfPlainTextFallback,
  buildTextReportPdfData,
  buildMetricsPdfData,
  buildSalesPdfData,
  buildEmsCardPdfData,
} from "../src/export/pdfExporter";
import { buildCreationAnalytics } from "../src/analytics/farmCharts";
import { buildEmsCode } from "../src/tools/emsCatalog";

describe("Exportação Profissional em PDF (A4)", () => {
  it("escapa HTML contra XSS e monta documento A4 com identidade FarmCare", () => {
    expect(escapeHtml(`<script>alert("x")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
    );

    const data = buildTextReportPdfData({
      title: "SISBOV — Anexo VII",
      subtitle: "Inventário oficial",
      farmName: "Fazenda Boa Vista",
      bodyText: "Brinco 001 | Nelore | 480 kg",
    });

    const html = buildPdfHtmlDocument(data);
    expect(html).toContain("@page { size: A4;");
    expect(html).toContain("Fazenda Boa Vista");
    expect(html).toContain("SISBOV — Anexo VII");
    expect(html).toContain("Brinco 001 | Nelore | 480 kg");

    const plain = buildPdfPlainTextFallback(data);
    expect(plain).toContain("SISBOV — Anexo VII");
    expect(plain).toContain("Brinco 001");
  });

  it("gera PDF de Indicadores/Gráficos, Vendas/CRM e Ficha Técnica EMS", () => {
    const analytics = buildCreationAnalytics({
      animals: [{ especie: "bovino", sexo: "F", fase: "cria", prenha: true }],
      farm: {
        producaoDiaria: [{ tipo: "ovos", quantidade: 50 }],
        encomendas: [{ valorTotal: 250, statusPedido: "entregue", statusPagamento: "pago" }],
        custos: [{ valor: 100 }],
      },
    });

    const metricsHtml = buildPdfHtmlDocument(
      buildMetricsPdfData({ farmName: "Sítio Sol", analytics })
    );
    expect(metricsHtml).toContain("Relatório de Indicadores, Gráficos &amp; Porcentagens");
    expect(metricsHtml).toContain("Taxa de Prenhez");

    const salesHtml = buildPdfHtmlDocument(
      buildSalesPdfData({
        farmName: "Sítio Sol",
        stats: { volumeNegocios: 250, lucroEstimado: 150, margemLucroPct: 60, totalRecebido: 250, totalAReceber: 0 },
        orders: [
          {
            data: "2026-11-29",
            clienteNome: "Padaria Central",
            itens: [{ quantidade: 10, unidade: "dúzia", produtoNome: "Ovos Caipiras" }],
            statusPedido: "entregue",
            statusPagamento: "pago",
            valorTotal: 250,
          },
        ],
        customers: [{ nome: "Padaria Central", cidade: "Campinas", totalPedidos: 1, totalGasto: 250, fidelidade: "Novo" }],
      })
    );
    expect(salesHtml).toContain("Padaria Central");
    expect(salesHtml).toContain("R$ 250,00");

    const emsDecoded = buildEmsCode({
      federation: "fife",
      breedCode: "BSH",
      coatCode: "n",
      eyeCode: "62",
    });
    const emsHtml = buildPdfHtmlDocument(buildEmsCardPdfData(emsDecoded));
    expect(emsHtml).toContain("BSH n 62");
    expect(emsHtml).toContain("British Shorthair");
  });
});
