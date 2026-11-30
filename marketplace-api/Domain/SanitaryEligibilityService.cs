namespace FarmCare.Marketplace.Api.Domain;

public sealed record AnimalDiseaseInput(string Nome, string Status);

public sealed record AnimalMedicationInput(
    string Remedio,
    DateOnly DataAplicacao,
    int CarenciaDias
);

public sealed record EligibilityCheckRequest(
    string Species,
    DateOnly? BirthDate,
    bool HasRecentPhoto,
    bool HasVetCertificateCrmv,
    string? VetCrmvNumber,
    bool SellerKycVerified,
    int SellerDisputeLossesCount,
    IReadOnlyList<AnimalDiseaseInput> Diseases,
    IReadOnlyList<AnimalMedicationInput> Medications
);

public sealed record EligibilityCheckResult(
    bool Eligible,
    TrustTier? TrustTier,
    int GuaranteeWindowDays,
    bool RequiresGtaNotice,
    IReadOnlyList<string> BlockingReasons,
    IReadOnlyList<string> Warnings
);

/// <summary>
/// Camada 1 da Blindagem Sanitária FarmCare:
/// valida se um animal pode ser publicado no Marketplace antes de ir para a vitrine.
/// </summary>
public sealed class SanitaryEligibilityService
{
    private static readonly HashSet<string> AllowedDomesticSpecies = new(StringComparer.OrdinalIgnoreCase)
    {
        "bovino", "bubalino", "equino", "suino", "ovino", "caprino",
        "canino", "felino", "ave", "pato", "coelho", "abelha"
    };

    private static readonly HashSet<string> PetCompanionSpecies = new(StringComparer.OrdinalIgnoreCase)
    {
        "canino", "felino"
    };

    private static readonly HashSet<string> GtaProductionSpecies = new(StringComparer.OrdinalIgnoreCase)
    {
        "bovino", "bubalino", "equino", "suino", "ovino", "caprino"
    };

    public EligibilityCheckResult Evaluate(EligibilityCheckRequest req, DateOnly? referenceDate = null)
    {
        var today = referenceDate ?? DateOnly.FromDateTime(DateTime.UtcNow);
        var blocks = new List<string>();
        var warnings = new List<string>();

        if (!req.SellerKycVerified)
            blocks.Add("Criador precisa concluir verificação KYC (CPF/CNPJ + endereço) antes de anunciar.");

        if (req.SellerDisputeLossesCount >= 2)
            blocks.Add("Conta de criador suspensa preventivamente por reincidência em disputas sanitárias.");

        if (string.IsNullOrWhiteSpace(req.Species) || !AllowedDomesticSpecies.Contains(req.Species.Trim()))
            blocks.Add("Espécie não permitida no Marketplace (fauna silvestre/não catalogada é bloqueada por conformidade IBAMA).");

        if (!req.HasRecentPhoto)
            blocks.Add("É obrigatório anexar foto recente do animal obtida no app.");

        // 1. Trava de doença ativa no prontuário
        var activeDiseases = (req.Diseases ?? [])
            .Where(d => string.Equals(d.Status, "em_tratamento", StringComparison.OrdinalIgnoreCase))
            .Select(d => d.Nome)
            .ToList();

        if (activeDiseases.Count > 0)
            blocks.Add($"Publicação bloqueada: animal possui doença em tratamento no prontuário ({string.Join(", ", activeDiseases)}).");

        // 2. Trava de carência sanitária ativa
        var activeWithdrawals = (req.Medications ?? [])
            .Where(m => m.CarenciaDias > 0 && m.DataAplicacao.AddDays(m.CarenciaDias) > today)
            .Select(m => $"{m.Remedio} (até {m.DataAplicacao.AddDays(m.CarenciaDias):dd/MM/yyyy})")
            .ToList();

        if (activeWithdrawals.Count > 0)
            blocks.Add($"Publicação bloqueada: período de carência sanitária ativo ({string.Join(", ", activeWithdrawals)}).");

        // 3. Regras específicas para Cães e Gatos (idade mínima + registro sanitário)
        var isPet = PetCompanionSpecies.Contains(req.Species.Trim());
        if (isPet)
        {
            if (req.BirthDate is null)
            {
                blocks.Add("Informe a data de nascimento para validar idade mínima de cães/gatos (60 dias).");
            }
            else
            {
                var ageDays = today.DayNumber - req.BirthDate.Value.DayNumber;
                if (ageDays < 60)
                    blocks.Add($"Filhote com {ageDays} dias: idade mínima para anúncio é de 60 dias.");
            }

            if ((req.Medications?.Count ?? 0) == 0)
                blocks.Add("Cães e gatos exigem ao menos 1 registro de vacina ou vermífugo no prontuário.");
        }

        // 4. Aviso obrigatório de GTA para pecuária/produção
        var requiresGta = GtaProductionSpecies.Contains(req.Species.Trim());
        if (requiresGta)
            warnings.Add("Transporte interestadual/intermunicipal desta espécie exige emissão de GTA (MAPA) pelo criador.");

        var isGold = req.HasVetCertificateCrmv && !string.IsNullOrWhiteSpace(req.VetCrmvNumber);
        if (!isGold)
            warnings.Add("Anexe um Laudo Veterinário recente com CRMV para conquistar o Selo Ouro e destaque na busca.");

        var guaranteeDays = isPet ? 7 : 3;

        return new EligibilityCheckResult(
            Eligible: blocks.Count == 0,
            TrustTier: blocks.Count == 0 ? (isGold ? TrustTier.GoldCrmv : TrustTier.Basic) : null,
            GuaranteeWindowDays: guaranteeDays,
            RequiresGtaNotice: requiresGta,
            BlockingReasons: blocks,
            Warnings: warnings
        );
    }
}
