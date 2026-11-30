# Stage 1: Build (.NET 8 SDK)
FROM mcr.microsoft.com/dotnet/sdk:8.0-alpine AS build
WORKDIR /src

COPY FarmCare.Marketplace.Api.csproj ./
RUN dotnet restore

COPY . ./
RUN dotnet publish -c Release -o /app/publish /p:UseAppHost=false

# Stage 2: Runtime enxuto (~90 MB RAM — pronto para Google Cloud Run)
FROM mcr.microsoft.com/dotnet/aspnet:8.0-alpine AS runtime
WORKDIR /app
ENV ASPNETCORE_URLS=http://+:8080
ENV DOTNET_EnableDiagnostics=0

COPY --from=build /app/publish ./
EXPOSE 8080

ENTRYPOINT ["dotnet", "FarmCare.Marketplace.Api.dll"]
