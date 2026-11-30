using FarmCare.Marketplace.Api.Domain;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(opts =>
{
    opts.SwaggerDoc("v1", new()
    {
        Title = "FarmCare Marketplace API",
        Version = "v1",
        Description = "API oficial do Marketplace FarmCare (C# .NET 8 + PostgreSQL/PostGIS + Custódia Sanitária + Mumbuca)."
    });
});

builder.Services.AddSingleton<SanitaryEligibilityService>();

builder.Services.AddCors(opts =>
{
    opts.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod()
    );
});

var app = builder.Build();

app.UseCors();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.MapGet("/health", () => Results.Ok(new
{
    status = "healthy",
    service = "FarmCare.Marketplace.Api",
    runtime = ".NET 8",
    timestamp = DateTimeOffset.UtcNow
}))
.WithName("HealthCheck")
.WithOpenApi();

app.MapPost("/api/v1/eligibility/check", (
    EligibilityCheckRequest request,
    SanitaryEligibilityService eligibilityService
) =>
{
    var result = eligibilityService.Evaluate(request);
    return Results.Ok(result);
})
.WithName("CheckAnimalMarketplaceEligibility")
.WithOpenApi();

app.Run();
