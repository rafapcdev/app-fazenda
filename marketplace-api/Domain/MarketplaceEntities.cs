namespace FarmCare.Marketplace.Api.Domain;

public enum ListingCategory
{
    Animal,
    Derivado,
    Insumo
}

public enum TrustTier
{
    Basic,
    GoldCrmv
}

public enum ListingStatus
{
    Draft,
    Moderating,
    Active,
    Reserved,
    Sold,
    Blocked
}

public enum PaymentMethod
{
    Pix,
    Card,
    MumbucaInPerson
}

public enum EscrowStatus
{
    AwaitingPayment,
    Held,
    PartialReleased,
    Released,
    Disputed,
    Refunded
}

public enum LedgerEntryType
{
    Charge,
    Hold,
    Fee,
    ReleaseP1,
    ReleaseFinal,
    Refund
}

public sealed class SellerProfile
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string FirebaseUid { get; set; } = string.Empty;
    public string FarmId { get; set; } = string.Empty;
    public string DocumentType { get; set; } = "CPF"; // CPF | CNPJ
    public string DocumentNumber { get; set; } = string.Empty;
    public string KycStatus { get; set; } = "Pending"; // Pending | Verified | Suspended
    public string? GatewayRecipientId { get; set; }
    public bool AcceptsMumbuca { get; set; }
    public string City { get; set; } = string.Empty;
    public string State { get; set; } = string.Empty;
    public int DisputeLossesCount { get; set; }
    public decimal RatingAvg { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class MarketplaceListing
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SellerProfileId { get; set; }
    public ListingCategory Category { get; set; }
    public string Species { get; set; } = string.Empty;
    public string Breed { get; set; } = string.Empty;
    public string? SourceAnimalId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal PriceBrl { get; set; }
    public bool AcceptsMumbuca { get; set; }
    public TrustTier TrustTier { get; set; } = TrustTier.Basic;
    public string HealthSummaryJson { get; set; } = "{}";
    public string City { get; set; } = string.Empty;
    public string State { get; set; } = string.Empty;
    public ListingStatus Status { get; set; } = ListingStatus.Draft;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class MarketplaceOrder
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ListingId { get; set; }
    public string BuyerFirebaseUid { get; set; } = string.Empty;
    public Guid SellerProfileId { get; set; }
    public PaymentMethod PaymentMethod { get; set; }
    public decimal GrossAmountBrl { get; set; }
    public decimal PlatformFeeBrl { get; set; }
    public decimal SellerNetBrl { get; set; }
    public EscrowStatus EscrowStatus { get; set; } = EscrowStatus.AwaitingPayment;
    public string? DeliveryPinHash { get; set; }
    public DateTimeOffset? DeliveredAt { get; set; }
    public DateTimeOffset? GuaranteeEndsAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class AnimalPassport
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OrderId { get; set; }
    public string SourceAnimalId { get; set; } = string.Empty;
    public string FromFirebaseUid { get; set; } = string.Empty;
    public string ToFirebaseUid { get; set; } = string.Empty;
    public string PdfStoragePath { get; set; } = string.Empty;
    public string Sha256Hash { get; set; } = string.Empty;
    public DateTimeOffset TransferredAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class OrderDispute
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OrderId { get; set; }
    public string OpenedByFirebaseUid { get; set; } = string.Empty;
    public string ReasonCode { get; set; } = string.Empty; // PreexistingDisease | BreedMismatch | NoDelivery
    public string VetCrmvNumber { get; set; } = string.Empty;
    public string VetReportStoragePath { get; set; } = string.Empty;
    public string Status { get; set; } = "Open";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class LedgerEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OrderId { get; set; }
    public LedgerEntryType EntryType { get; set; }
    public decimal AmountBrl { get; set; }
    public string? GatewayTxId { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}
