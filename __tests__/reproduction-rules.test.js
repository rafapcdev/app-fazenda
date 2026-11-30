jest.mock("react-native", () => ({
  Platform: { OS: "android" },
  Alert: { alert: jest.fn() },
  Linking: { openURL: jest.fn(() => Promise.resolve()) },
}));

const {
  getBirthEstimate,
  calculateReproductiveMetrics,
  isValidEmailFormat,
  toIsoDate,
  transformToDate,
  formatDate,
  parseAnimalToSubmit,
  formatDisplayValue,
  getSpeciesInfo,
  CRIADOURO_TIPOS,
  getCriadouroTipoInfo,
} = require("../functions/app");

describe("Regras Zootécnicas Multi-Espécies e Correções P0 (functions/app.js)", () => {
  it("calcula previsão de parto correta por espécie", () => {
    const base = new Date(2026, 0, 1); // 01/01/2026
    expect(getBirthEstimate(base, true, "bovino")).toBe("13/10/2026"); // +285d
    expect(getBirthEstimate(base, true, "suino")).toBe("25/04/2026"); // +114d
    expect(getBirthEstimate(base, true, "ovino")).toBe("31/05/2026"); // +150d
    expect(getBirthEstimate(base, true, "caprino")).toBe("31/05/2026"); // +150d
    expect(getBirthEstimate(base, true, "equino")).toBe("07/12/2026"); // +340d
    expect(getBirthEstimate(base, true, "bubalino")).toBe("07/11/2026"); // +310d
    expect(getBirthEstimate(base, true, "canino")).toBe("05/03/2026"); // +63d
    expect(getBirthEstimate(base, true, "ave")).toBe("22/01/2026"); // +21d
    expect(getBirthEstimate(base, true, "felino")).toBe("07/03/2026"); // +65d
    expect(getBirthEstimate(base, true, "coelho")).toBe("01/02/2026"); // +31d
    expect(getBirthEstimate(base, true, "outro", 60)).toBe("02/03/2026"); // +60d custom
  });

  it("expõe catálogo de criadouros e raças sugeridas para canis, aviários, búfalos, equinos e fazendas", () => {
    expect(CRIADOURO_TIPOS.map((t) => t.id)).toEqual(
      expect.arrayContaining([
        "canil",
        "aviario",
        "fazenda",
        "bubalinocultura",
        "haras",
        "gatil",
        "misto",
      ])
    );
    expect(getCriadouroTipoInfo("canil").defaultSpecies).toBe("canino");
    expect(getCriadouroTipoInfo("aviario").defaultSpecies).toBe("ave");
    expect(getCriadouroTipoInfo("bubalinocultura").defaultSpecies).toBe("bubalino");
    expect(getCriadouroTipoInfo("haras").defaultSpecies).toBe("equino");
    expect(getSpeciesInfo("canino").breeds).toContain("Border Collie");
    expect(getSpeciesInfo("ave").breeds).toContain("Índio Gigante");
    expect(getSpeciesInfo("bovino").breeds).toContain("Nelore");
    expect(getSpeciesInfo("bubalino").breeds).toEqual(
      expect.arrayContaining(["Murrah", "Jafarabadi", "Mediterrâneo", "Carabao"])
    );
    expect(getSpeciesInfo("equino").breeds).toEqual(
      expect.arrayContaining(["Mangalarga Marchador", "Quarto de Milha", "Paint Horse"])
    );
  });

  it("aceita domínios .com.br, .agro.br e outros e-mails válidos", () => {
    expect(isValidEmailFormat("produtor@fazenda.com.br")).toBe(true);
    expect(isValidEmailFormat("vet@clinica.agro.br")).toBe(true);
    expect(isValidEmailFormat("teste@gmail.com")).toBe(true);
    expect(isValidEmailFormat("invalido-sem-arroba.com")).toBe(false);
    expect(isValidEmailFormat("sem@tld")).toBe(false);
  });

  it("converte datas ISO e legadas DD/MM/YYYY sem depender do idioma do aparelho", () => {
    expect(toIsoDate(new Date(2026, 10, 29))).toBe("2026-11-29");
    expect(formatDate("2026-11-29")).toBe("29/11/2026");
    expect(formatDate("29/11/2026")).toBe("29/11/2026");
    expect(transformToDate("")).toBeNull();
    expect(formatDate("")).toBe("");
  });

  it("calcula métricas reprodutivas apenas sobre fêmeas e sem divisão por zero", () => {
    const animals = [
      { especie: "bovino", sexo: "F", peso: 500, cio: true, prenha: false, inseminacao: [] },
      { especie: "suino", sexo: "F", peso: 200, cio: false, prenha: false, inseminacao: [] },
      { especie: "equino", sexo: "M", peso: 500, cio: false, prenha: false, inseminacao: [] },
    ];

    const metrics = calculateReproductiveMetrics(animals);
    expect(metrics.total).toBe(3);
    expect(metrics.totalFemeas).toBe(2);
    expect(metrics.totalMachos).toBe(1);
    expect(metrics.mediaPeso).toBeCloseTo(400, 2);
    // Sem inseminações: taxa de concepção deve ser 0 (nunca NaN ou Infinity)
    expect(metrics.taxaConcepcao).toBe(0);
    expect(metrics.taxaDeteccaoCio).toBe(50);
    expect(metrics.porEspecie["Bovino (Bois e Vacas)"]).toBe(1);
    expect(metrics.porEspecie["Suíno (Porcos)"]).toBe(1);
    expect(metrics.porEspecie["Equino (Cavalos)"]).toBe(1);
  });

  it("zera cio/prenhez automaticamente ao salvar animal macho e formata exibição", () => {
    const parsed = parseAnimalToSubmit({
      nome: "  Touro Bravo ",
      especie: "bovino",
      sexo: "M",
      peso: "620,5",
      dataNacimento: new Date(2023, 5, 10),
      cio: true,
      dataCio: new Date(2026, 0, 1),
      prenha: true,
      dataPrenha: new Date(2026, 0, 1),
    });

    expect(parsed.nome).toBe("Touro Bravo");
    expect(parsed.peso).toBe(620.5);
    expect(parsed.dataNacimento).toBe("2023-06-10");
    expect(parsed.cio).toBe(false);
    expect(parsed.dataCio).toBe("");
    expect(parsed.prenha).toBe(false);
    expect(parsed.dataPrenha).toBe("");
    expect(formatDisplayValue("especie", "suino")).toBe("Suíno (Porcos)");
    expect(formatDisplayValue("sexo", "M")).toBe("Macho");
    expect(formatDisplayValue("cio", false)).toBe("Não");
  });
});
