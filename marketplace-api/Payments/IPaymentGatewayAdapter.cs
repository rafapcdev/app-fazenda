using FarmCare.Marketplace.Api.Domain;

namespace FarmCare.Marketplace.Api.Payments;

public sealed record CreateEscrowChargeRequest(
    Guid OrderId,
    string SellerRecipientId,
    PaymentMethod Method,
    decimal GrossAmountBrl,
    decimal PlatformFeeBrl,
    string BuyerName,
    string BuyerDocument,
    string Description
);

public sealed record EscrowChargeResult(
    bool Success,
    string? GatewayTxId,
    string? PixCopyPasteCode,
    string? PixQrCodeBase64,
    string? CheckoutUrl,
    string? ErrorMessage
);

public sealed record EscrowTransferResult(
    bool Success,
    string? GatewayTransferId,
    string? ErrorMessage
);

/// <summary>
/// Interface desacoplada para gateways brasileiros com Split + Custódia
/// (Asaas no MVP, Pagar.me na escala e futuro convênio MumbucaGatewayAdapter).
/// </summary>
public interface IPaymentGatewayAdapter
{
    string ProviderName { get; }

    Task<EscrowChargeResult> CreateSplitChargeAsync(
        CreateEscrowChargeRequest request,
        CancellationToken ct = default
    );

    /// <summary>
    /// Libera parcela (ex.: 30% no check-in da entrega ou 70% finais pós-janela sanitária).
    /// </summary>
    Task<EscrowTransferResult> ReleaseEscrowSliceAsync(
        string gatewayTxId,
        string sellerRecipientId,
        decimal amountBrl,
        string reason,
        CancellationToken ct = default
    );

    /// <summary>
    /// Estorna valor ao comprador em caso de disputa homologada com Laudo CRMV.
    /// </summary>
    Task<EscrowTransferResult> RefundEscrowAsync(
        string gatewayTxId,
        decimal amountBrl,
        string reason,
        CancellationToken ct = default
    );
}
