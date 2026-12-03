import React, { useMemo, useState } from "react";
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    Share,
    Switch,
    StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import { useRouter } from "expo-router";
import { accountRef, readAccount, updateAccount } from "@/src/offline/runtimeSync";
import { useAuth } from "@/contexts/AuthContext";
import CustomModal from "../CustomModal";
import PublishMarketplaceModal from "../marketplace/PublishMarketplaceModal";
import RenderInput from "../RenderInput";
import CustomButton from "../CustomButton";
import AnimatedPressable from "../ui/AnimatedPressable";
import EmptyState from "../ui/EmptyState";
import Badge from "../ui/Badge";
import QrCodeSvg from "../ui/QrCodeSvg";
import { AlertMessage, ConfirmAction } from "../../functions/Alert";
import { buildSalesPdfData, exportDocumentToPdf } from "../../src/export/pdfExporter";
import { lookupViaCep, lookupCnpj, formatCep } from "../../src/services/externalApis";
import { formatDate, openWhatsApp, resolveFarmCriadouroInfo } from "../../functions/app";
import {
    ORDER_STATUSES,
    PAYMENT_STATUSES,
    getOrderStatusInfo,
    getPaymentStatusInfo,
    createCustomerRecord,
    enrichCustomersWithOrders,
    createOrderRecord,
    calculateCommercialStats,
    buildPublicStorePayload,
    buildStoreUrl,
} from "../../functions/farmOperations";
import { appStyles, palette, radius, shadows, spacing } from "../../styles/app";

const SUB_TABS = [
    { id: "vendas", label: "Encomendas", icon: "receipt-outline" },
    { id: "clientes", label: "Clientes", icon: "people-outline" },
    { id: "loja", label: "Loja & QR", icon: "qr-code-outline" },
];

function fmtMoney(val) {
    return `R$ ${(Number(val) || 0).toFixed(2).replace(".", ",")}`;
}

export default function SalesStoreRoute({ farmId, farm, onFarmUpdated }) {
    const { user } = useAuth();
    const router = useRouter();
    const criadouroInfo = useMemo(() => resolveFarmCriadouroInfo(farm), [farm]);
    const [subTab, setSubTab] = useState("vendas");
    const [saving, setSaving] = useState(false);
    const [marketPubModal, setMarketPubModal] = useState(false);

    // Modal Nova Encomenda
    const [orderModal, setOrderModal] = useState(false);
    const [orderClienteId, setOrderClienteId] = useState("");
    const [orderClienteNome, setOrderClienteNome] = useState("");
    const [orderClienteTel, setOrderClienteTel] = useState("");
    const [orderProduto, setOrderProduto] = useState("");
    const [orderQtd, setOrderQtd] = useState("1");
    const [orderUnidade, setOrderUnidade] = useState(criadouroInfo.defaultOrderUnit || "unid.");
    const [orderPreco, setOrderPreco] = useState("");
    const [orderPago, setOrderPago] = useState(false);
    const [orderObs, setOrderObs] = useState("");

    // Modal Novo Cliente (CRM)
    const [clientModal, setClientModal] = useState(false);
    const [cliCnpj, setCliCnpj] = useState("");
    const [cliCep, setCliCep] = useState("");
    const [cliLookupBusy, setCliLookupBusy] = useState(false);
    const [cliNome, setCliNome] = useState("");
    const [cliTel, setCliTel] = useState("");
    const [cliEmail, setCliEmail] = useState("");
    const [cliCidade, setCliCidade] = useState("");
    const [cliPref, setCliPref] = useState("");

    // Modal Produto na Loja Online
    const [storeProdModal, setStoreProdModal] = useState(false);
    const [spNome, setSpNome] = useState("");
    const [spCategoria, setSpCategoria] = useState("producao");
    const [spEmsCode, setSpEmsCode] = useState("");
    const [spPreco, setSpPreco] = useState("");
    const [spUnidade, setSpUnidade] = useState("dúzia");
    const [spDesc, setSpDesc] = useState("");

    const encomendas = useMemo(
        () => (Array.isArray(farm?.encomendas) ? farm.encomendas : []),
        [farm?.encomendas]
    );
    const clientesRaw = useMemo(
        () => (Array.isArray(farm?.clientes) ? farm.clientes : []),
        [farm?.clientes]
    );
    const clientes = useMemo(
        () => enrichCustomersWithOrders(clientesRaw, encomendas),
        [clientesRaw, encomendas]
    );
    const lojaConfig = useMemo(() => {
        const existing = farm?.lojaOnline || {};
        return {
            ativa: existing.ativa !== false,
            nomeLoja: existing.nomeLoja || farm?.nome || "Loja do Criador",
            descricao:
                existing.descricao ||
                "Produtos frescos direto da nossa exploração: ovos, leite, mel, queijos e animais selecionados.",
            cidade: existing.cidade || farm?.endereco || "",
            whatsapp: existing.whatsapp || farm?.telefone || "",
            produtos: Array.isArray(existing.produtos) ? existing.produtos : [],
        };
    }, [farm]);

    const stats = useMemo(
        () =>
            calculateCommercialStats({
                encomendas,
                custos: farm?.custos || [],
                producao: farm?.producaoDiaria || [],
                clientes: clientesRaw,
                estoque: farm?.stocksExploracao || [],
            }),
        [encomendas, farm?.custos, farm?.producaoDiaria, clientesRaw, farm?.stocksExploracao]
    );

    const storeUrl = useMemo(() => buildStoreUrl(farmId), [farmId]);

    async function persistFarmPatch(patch, syncPublicStoreConfig = null) {
        if (!user || !farmId) return false;
        setSaving(true);
        try {
            const userDoc = accountRef(user.uid);
            const snap = await readAccount(userDoc);
            const data = snap.data() || {};
            const allFarms = Array.isArray(data.fazendas) ? data.fazendas : [];

            let updatedCurrent = null;
            const nextFarms = allFarms.map((f) => {
                if (f.id !== farmId) return f;
                updatedCurrent = { ...f, ...patch };
                return updatedCurrent;
            });

            const publicPayload = syncPublicStoreConfig && updatedCurrent ? buildPublicStorePayload({
                farm: updatedCurrent, ownerId: user.uid, lojaConfig: syncPublicStoreConfig,
            }) : undefined;
            await updateAccount(userDoc, {
                fazendas: nextFarms,
                atualizadoEm: new Date(),
            }, publicPayload);

            if (updatedCurrent && onFarmUpdated) {
                onFarmUpdated(updatedCurrent);
            }
            return true;
        } catch (err) {
            AlertMessage(`Erro ao salvar alterações: ${err.message}`);
            return false;
        } finally {
            setSaving(false);
        }
    }

    // ==================== ENCOMENDAS ====================
    async function handleCreateOrder() {
        if (!orderProduto.trim()) {
            AlertMessage("Informe o produto ou item da encomenda.");
            return;
        }
        const priceNum = parseFloat(String(orderPreco || "0").replace(",", "."));
        if (!Number.isFinite(priceNum) || priceNum < 0) {
            AlertMessage("Informe um preço unitário válido.");
            return;
        }

        const selectedCli = clientesRaw.find((c) => c.id === orderClienteId);
        const order = createOrderRecord({
            clienteId: selectedCli?.id || "",
            clienteNome: selectedCli?.nome || orderClienteNome || "Cliente avulso",
            clienteTelefone: selectedCli?.telefone || orderClienteTel || "",
            produtoNome: orderProduto,
            quantidade: orderQtd,
            unidade: orderUnidade,
            precoUnitario: priceNum,
            statusPagamento: orderPago ? "pago" : "pendente",
            obs: orderObs,
        });

        const ok = await persistFarmPatch({
            encomendas: [order, ...encomendas],
        });
        if (ok) {
            setOrderModal(false);
            setOrderProduto("");
            setOrderQtd("1");
            setOrderPreco("");
            setOrderObs("");
            setOrderPago(false);
        }
    }

    async function cycleOrderStatus(order) {
        const flow = ["pendente", "em_preparacao", "entregue"];
        const idx = flow.indexOf(order.statusPedido);
        const nextStatus = flow[(idx + 1) % flow.length];
        const nextList = encomendas.map((o) =>
            o.id === order.id ? { ...o, statusPedido: nextStatus } : o
        );
        await persistFarmPatch({ encomendas: nextList });
    }

    async function toggleOrderPayment(order) {
        const nextPay = order.statusPagamento === "pago" ? "pendente" : "pago";
        const nextList = encomendas.map((o) =>
            o.id === order.id ? { ...o, statusPagamento: nextPay } : o
        );
        await persistFarmPatch({ encomendas: nextList });
    }

    function deleteOrder(orderId) {
        ConfirmAction("Excluir encomenda", "Deseja remover esta encomenda?", async () => {
            await persistFarmPatch({
                encomendas: encomendas.filter((o) => o.id !== orderId),
            });
        });
    }

    // ==================== CLIENTES (CRM) ====================
    async function handleLookupClientCnpj() {
        setCliLookupBusy(true);
        try {
            const company = await lookupCnpj(cliCnpj);
            if (company.nomeFantasia) setCliNome(company.nomeFantasia);
            if (company.cidade) {
                setCliCidade(
                    company.uf ? `${company.cidade} - ${company.uf}` : company.cidade
                );
            }
            if (company.telefone) setCliTel(company.telefone);
            if (company.email) setCliEmail(company.email);
        } catch (err) {
            AlertMessage(err.message, "Consulta CNPJ (BrasilAPI)");
        } finally {
            setCliLookupBusy(false);
        }
    }

    async function handleLookupClientCep(cepVal) {
        setCliLookupBusy(true);
        try {
            const addr = await lookupViaCep(cepVal ?? cliCep);
            setCliCep(addr.cep);
            setCliCidade(addr.formatted);
        } catch (err) {
            AlertMessage(err.message, "Consulta ViaCEP");
        } finally {
            setCliLookupBusy(false);
        }
    }

    async function handleCreateClient() {
        if (!cliNome.trim()) {
            AlertMessage("Informe o nome do cliente.");
            return;
        }
        const client = createCustomerRecord({
            nome: cliNome,
            telefone: cliTel,
            email: cliEmail,
            cidade: cliCidade,
            preferencias: cliPref,
        });
        const ok = await persistFarmPatch({
            clientes: [client, ...clientesRaw],
        });
        if (ok) {
            setClientModal(false);
            setCliNome("");
            setCliTel("");
            setCliEmail("");
            setCliCidade("");
            setCliPref("");
        }
    }

    function deleteClient(clientId, name) {
        ConfirmAction("Excluir cliente", `Remover "${name}" do CRM?`, async () => {
            await persistFarmPatch({
                clientes: clientesRaw.filter((c) => c.id !== clientId),
            });
        });
    }

    // ==================== LOJA ONLINE & QR ====================
    async function toggleStoreActive(nextVal) {
        const nextCfg = { ...lojaConfig, ativa: nextVal };
        await persistFarmPatch({ lojaOnline: nextCfg }, nextCfg);
    }

    async function handleAddStoreProduct() {
        if (!spNome.trim()) {
            AlertMessage("Informe o nome do produto para a loja online.");
            return;
        }
        const priceNum = parseFloat(String(spPreco || "0").replace(",", "."));
        const newProd = {
            id: `prod_${Date.now()}`,
            nome: spNome.trim(),
            categoria: spCategoria,
            emsCode: spEmsCode.trim(),
            preco: Number.isFinite(priceNum) ? priceNum : 0,
            unidade: spUnidade.trim() || "unid.",
            descricao: spDesc.trim(),
            disponivel: true,
        };
        const nextCfg = {
            ...lojaConfig,
            produtos: [newProd, ...lojaConfig.produtos],
        };
        const ok = await persistFarmPatch({ lojaOnline: nextCfg }, nextCfg);
        if (ok) {
            setStoreProdModal(false);
            setSpNome("");
            setSpEmsCode("");
            setSpPreco("");
            setSpDesc("");
        }
    }

    async function toggleStoreProductAvailability(prodId) {
        const nextCfg = {
            ...lojaConfig,
            produtos: lojaConfig.produtos.map((p) =>
                p.id === prodId ? { ...p, disponivel: !p.disponivel } : p
            ),
        };
        await persistFarmPatch({ lojaOnline: nextCfg }, nextCfg);
    }

    async function removeStoreProduct(prodId) {
        const nextCfg = {
            ...lojaConfig,
            produtos: lojaConfig.produtos.filter((p) => p.id !== prodId),
        };
        await persistFarmPatch({ lojaOnline: nextCfg }, nextCfg);
    }

    async function handlePublishStoreNow() {
        const ok = await persistFarmPatch({ lojaOnline: lojaConfig }, lojaConfig);
        if (ok) {
            AlertMessage(
                `Loja sincronizada! Compartilhe o link ou QR Code:\n${storeUrl}`,
                "Loja Online Ativa"
            );
        }
    }

    async function handleShareStore() {
        try {
            await Share.share({
                title: `Loja Online — ${lojaConfig.nomeLoja}`,
                message: `Confira os produtos frescos de ${lojaConfig.nomeLoja} e faça sua encomenda: ${storeUrl}`,
            });
        } catch {
            AlertMessage(`Link da loja:\n${storeUrl}`, "Loja Online");
        }
    }

    return (
        <View style={appStyles.container}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                {/* PAINEL DE ESTATÍSTICAS COMERCIAIS & LUCRO ESTIMADO */}
                <View style={styles.statsBanner}>
                    <View style={styles.statsTopRow}>
                        <View style={styles.statBlock}>
                            <Text style={styles.statLabel}>Volume de Negócios</Text>
                            <Text style={styles.statValue}>{fmtMoney(stats.volumeNegocios)}</Text>
                        </View>
                        <View style={styles.statDivider} />
                        <View style={styles.statBlock}>
                            <Text style={styles.statLabel}>Lucro Estimado</Text>
                            <Text
                                style={[
                                    styles.statValue,
                                    stats.lucroEstimado < 0 && { color: "#FECACA" },
                                ]}
                            >
                                {fmtMoney(stats.lucroEstimado)}
                            </Text>
                        </View>
                    </View>
                    <View style={styles.statsBottomRow}>
                        <Text style={styles.statMini}>
                            Recebido: {fmtMoney(stats.totalRecebido)}
                        </Text>
                        <Text style={styles.statMini}>
                            A receber: {fmtMoney(stats.totalAReceber)}
                        </Text>
                        <Text style={styles.statMini}>
                            Margem: {stats.margemLucroPct}%
                        </Text>
                    </View>
                    <TouchableOpacity
                        style={styles.pdfBannerBtn}
                        onPress={() =>
                            exportDocumentToPdf(
                                buildSalesPdfData({
                                    farmName: farm?.nome,
                                    stats,
                                    orders: encomendas,
                                    customers: clientes,
                                })
                            ).catch((e) => AlertMessage(`Erro ao gerar PDF: ${e.message}`))
                        }
                        activeOpacity={0.85}
                    >
                        <Ionicons name="document-text-outline" size={14} color={palette.inkInverse} />
                        <Text style={styles.pdfBannerBtnText}>
                            Exportar Relatório de Vendas & CRM (PDF)
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* SUB-ABAS */}
                <View style={styles.subTabBar}>
                    {SUB_TABS.map((t) => {
                        const active = subTab === t.id;
                        return (
                            <AnimatedPressable
                                key={t.id}
                                style={[
                                    styles.subTabPill,
                                    active && styles.subTabPillActive,
                                ]}
                                onPress={() => setSubTab(t.id)}
                                scaleTo={0.96}
                                haptic
                            >
                                <Ionicons
                                    name={t.icon}
                                    size={15}
                                    color={active ? palette.inkInverse : palette.inkSecondary}
                                />
                                <Text
                                    style={[
                                        styles.subTabText,
                                        active && styles.subTabTextActive,
                                    ]}
                                >
                                    {t.label}
                                </Text>
                            </AnimatedPressable>
                        );
                    })}
                </View>

                {/* ==================== SUB-ABA 1: ENCOMENDAS ==================== */}
                {subTab === "vendas" ? (
                    <View>
                        <CustomButton
                            buttonText="Nova Encomenda / Venda"
                            icon="add-circle-outline"
                            onPress={() => setOrderModal(true)}
                            customTouchableStyle={{ marginBottom: spacing.md }}
                        />

                        {encomendas.length === 0 ? (
                            <EmptyState
                                icon="receipt-outline"
                                title="Nenhuma encomenda registrada"
                                subtitle="Centralize pedidos de ovos, mel, leite, filhotes ou animais com controle de entrega e pagamento."
                                actionLabel="Criar primeira encomenda"
                                onAction={() => setOrderModal(true)}
                            />
                        ) : (
                            encomendas.map((ord) => {
                                const stInfo = getOrderStatusInfo(ord.statusPedido);
                                const payInfo = getPaymentStatusInfo(ord.statusPagamento);
                                const firstItem = ord.itens?.[0];

                                return (
                                    <View key={ord.id} style={styles.card}>
                                        <View style={styles.cardHeaderRow}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.cardTitle}>
                                                    {ord.clienteNome}
                                                </Text>
                                                <Text style={styles.itemMeta}>
                                                    {formatDate(ord.data)} •{" "}
                                                    {firstItem
                                                        ? `${firstItem.quantidade} ${firstItem.unidade} de ${firstItem.produtoNome}`
                                                        : "Pedido"}
                                                </Text>
                                            </View>
                                            <Text style={styles.orderPrice}>
                                                {fmtMoney(ord.valorTotal)}
                                            </Text>
                                        </View>

                                        <View style={styles.orderActionsRow}>
                                            <TouchableOpacity
                                                style={[
                                                    styles.statusPill,
                                                    { backgroundColor: stInfo.bg },
                                                ]}
                                                disabled={saving}
                                                onPress={() => cycleOrderStatus(ord)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.statusPillText,
                                                        { color: stInfo.color },
                                                    ]}
                                                >
                                                    Pedido: {stInfo.label} ↻
                                                </Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                style={[
                                                    styles.statusPill,
                                                    { backgroundColor: payInfo.bg },
                                                ]}
                                                disabled={saving}
                                                onPress={() => toggleOrderPayment(ord)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.statusPillText,
                                                        { color: payInfo.color },
                                                    ]}
                                                >
                                                    {payInfo.label} ↻
                                                </Text>
                                            </TouchableOpacity>

                                            <View style={{ flexDirection: "row", gap: 6 }}>
                                                {ord.clienteTelefone ? (
                                                    <TouchableOpacity
                                                        style={[
                                                            styles.iconSquareBtn,
                                                            { backgroundColor: palette.whatsappSoft },
                                                        ]}
                                                        onPress={() =>
                                                            openWhatsApp(ord.clienteTelefone)
                                                        }
                                                    >
                                                        <Ionicons
                                                            name="logo-whatsapp"
                                                            size={16}
                                                            color={palette.whatsapp}
                                                        />
                                                    </TouchableOpacity>
                                                ) : null}
                                                <TouchableOpacity
                                                    style={[
                                                        styles.iconSquareBtn,
                                                        { backgroundColor: palette.dangerSoft },
                                                    ]}
                                                    onPress={() => deleteOrder(ord.id)}
                                                >
                                                    <Ionicons
                                                        name="trash-outline"
                                                        size={16}
                                                        color={palette.danger}
                                                    />
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    </View>
                                );
                            })
                        )}
                    </View>
                ) : null}

                {/* ==================== SUB-ABA 2: MINI-CRM DE CLIENTES ==================== */}
                {subTab === "clientes" ? (
                    <View>
                        <CustomButton
                            buttonText="Novo Cliente no Mini-CRM"
                            icon="person-add-outline"
                            onPress={() => setClientModal(true)}
                            customTouchableStyle={{ marginBottom: spacing.md }}
                        />

                        {clientes.length === 0 ? (
                            <EmptyState
                                icon="people-outline"
                                title="Nenhum cliente cadastrado"
                                subtitle="Cadastre compradores recorrentes de ovos, leite, mel ou ninhadas para acompanhar histórico e fidelidade."
                                actionLabel="Adicionar cliente"
                                onAction={() => setClientModal(true)}
                            />
                        ) : (
                            clientes.map((cli) => (
                                <View key={cli.id} style={styles.card}>
                                    <View style={styles.cardHeaderRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.cardTitle}>{cli.nome}</Text>
                                            <Text style={styles.itemMeta}>
                                                {cli.cidade ? `${cli.cidade} • ` : ""}
                                                {cli.totalPedidos}{" "}
                                                {cli.totalPedidos === 1
                                                    ? "encomenda"
                                                    : "encomendas"}{" "}
                                                • Total: {fmtMoney(cli.totalGasto)}
                                            </Text>
                                        </View>
                                        <Badge
                                            label={cli.fidelidade}
                                            variant={
                                                cli.fidelidade === "VIP"
                                                    ? "primary"
                                                    : cli.fidelidade === "Recorrente"
                                                      ? "info"
                                                      : "warning"
                                            }
                                        />
                                    </View>

                                    {cli.preferencias ? (
                                        <Text style={styles.itemObs}>
                                            Preferências: {cli.preferencias}
                                        </Text>
                                    ) : null}

                                    <View style={styles.clientFooterRow}>
                                        <TouchableOpacity
                                            style={[
                                                styles.contactPill,
                                                { backgroundColor: palette.whatsappSoft },
                                            ]}
                                            onPress={() => openWhatsApp(cli.telefone)}
                                        >
                                            <Ionicons
                                                name="logo-whatsapp"
                                                size={15}
                                                color={palette.whatsapp}
                                            />
                                            <Text
                                                style={[
                                                    styles.contactText,
                                                    { color: palette.whatsapp },
                                                ]}
                                            >
                                                {cli.telefone || "Sem WhatsApp"}
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[
                                                styles.iconSquareBtn,
                                                { backgroundColor: palette.dangerSoft },
                                            ]}
                                            onPress={() => deleteClient(cli.id, cli.nome)}
                                        >
                                            <Ionicons
                                                name="trash-outline"
                                                size={16}
                                                color={palette.danger}
                                            />
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ))
                        )}
                    </View>
                ) : null}

                {/* ==================== SUB-ABA 3: LOJA ONLINE & QR CODE ==================== */}
                {subTab === "loja" ? (
                    <View>
                        <View
                            style={[
                                styles.card,
                                {
                                    borderColor: palette.primaryBorder,
                                    backgroundColor: palette.primarySoft,
                                },
                            ]}
                        >
                            <View style={styles.cardHeaderRow}>
                                <View style={{ flex: 1 }}>
                                    <Text
                                        style={[styles.cardTitle, { color: palette.primaryDark }]}
                                    >
                                        Mercado FarmCare Unificado (iFood / ML Agro)
                                    </Text>
                                    <Text style={styles.itemMeta}>
                                        Publique ovos, mel, queijos, insumos ou animais verificados
                                        na vitrine geral com filtro de cidade e Moeda Mumbuca.
                                    </Text>
                                </View>
                                <Badge label="Etapa 1" variant="primary" />
                            </View>
                            <View style={[styles.qrActionsRow, { marginTop: 10 }]}>
                                <CustomButton
                                    buttonText="Publicar Produto"
                                    icon="add-circle-outline"
                                    onPress={() => setMarketPubModal(true)}
                                    customTouchableStyle={{ flex: 1, marginTop: 0 }}
                                />
                                <CustomButton
                                    buttonText="Abrir Mercado"
                                    icon="compass-outline"
                                    onPress={() => router.push("/mercado")}
                                    customTouchableStyle={{
                                        flex: 1,
                                        marginTop: 0,
                                        backgroundColor: palette.info,
                                    }}
                                />
                            </View>
                        </View>

                        <View style={styles.card}>
                            <View style={styles.cardHeaderRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.cardTitle}>
                                        Loja Online Pública Automática
                                    </Text>
                                    <Text style={styles.itemMeta}>
                                        Clientes escaneiam o QR Code e fazem encomendas sem login
                                    </Text>
                                </View>
                                <Switch
                                    value={lojaConfig.ativa}
                                    onValueChange={toggleStoreActive}
                                    trackColor={{
                                        false: palette.borderStrong,
                                        true: palette.primaryLight,
                                    }}
                                    thumbColor={palette.surface}
                                />
                            </View>

                            <View style={styles.qrSection}>
                                <QrCodeSvg value={storeUrl} size={176} />
                                <Text style={styles.storeUrlText} selectable>
                                    {storeUrl}
                                </Text>
                                <View style={styles.qrActionsRow}>
                                    <CustomButton
                                        buttonText="Abrir Loja"
                                        icon="storefront-outline"
                                        onPress={() => router.push(`/loja/${farmId}`)}
                                        customTouchableStyle={{ flex: 1, marginTop: 0 }}
                                    />
                                    <CustomButton
                                        buttonText="Compartilhar"
                                        icon="share-social-outline"
                                        onPress={handleShareStore}
                                        customTouchableStyle={{
                                            flex: 1,
                                            marginTop: 0,
                                            backgroundColor: palette.info,
                                        }}
                                    />
                                </View>
                                <TouchableOpacity
                                    style={styles.syncLinkBtn}
                                    onPress={handlePublishStoreNow}
                                    disabled={saving}
                                >
                                    <Ionicons
                                        name="cloud-upload-outline"
                                        size={15}
                                        color={palette.primary}
                                    />
                                    <Text style={styles.syncLinkText}>
                                        Publicar / Atualizar catálogo público agora
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        <View style={styles.catalogHeader}>
                            <Text style={styles.cardTitle}>
                                Catálogo da Loja ({lojaConfig.produtos.length})
                            </Text>
                            <TouchableOpacity
                                style={styles.addChipBtn}
                                onPress={() => setStoreProdModal(true)}
                            >
                                <Ionicons name="add" size={16} color={palette.primary} />
                                <Text style={styles.addChipText}>Produto</Text>
                            </TouchableOpacity>
                        </View>

                        {lojaConfig.produtos.length === 0 ? (
                            <EmptyState
                                icon="storefront-outline"
                                title="Adicione produtos à sua loja"
                                subtitle="Ex: Dúzia de Ovos Caipiras, Mel Silvestre 500g, Leite Fresco ou Queijo Artesanal."
                                actionLabel="Adicionar produto"
                                onAction={() => setStoreProdModal(true)}
                            />
                        ) : (
                            lojaConfig.produtos.map((prod) => (
                                <View key={prod.id} style={styles.card}>
                                    <View style={styles.cardHeaderRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.cardTitle}>{prod.nome}</Text>
                                            <Text style={styles.itemMeta}>
                                                {fmtMoney(prod.preco)} / {prod.unidade}
                                            </Text>
                                            {prod.descricao ? (
                                                <Text style={styles.itemObs}>
                                                    {prod.descricao}
                                                </Text>
                                            ) : null}
                                        </View>
                                        <TouchableOpacity
                                            onPress={() =>
                                                toggleStoreProductAvailability(prod.id)
                                            }
                                        >
                                            <Badge
                                                label={
                                                    prod.disponivel ? "Disponível" : "Pausado"
                                                }
                                                variant={prod.disponivel ? "primary" : "warning"}
                                            />
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[
                                                styles.iconSquareBtn,
                                                { backgroundColor: palette.dangerSoft },
                                            ]}
                                            onPress={() => removeStoreProduct(prod.id)}
                                        >
                                            <Ionicons
                                                name="trash-outline"
                                                size={16}
                                                color={palette.danger}
                                            />
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ))
                        )}
                    </View>
                ) : null}
            </ScrollView>

            {/* MODAL: NOVA ENCOMENDA */}
            <CustomModal
                modalVisible={orderModal}
                setModalVisible={setOrderModal}
                modalTitle="Nova Encomenda"
            >
                {clientesRaw.length > 0 ? (
                    <>
                        <Text style={appStyles.fieldLabel}>Selecionar cliente do CRM</Text>
                        <View style={appStyles.pickerContainer}>
                            <Picker
                                selectedValue={orderClienteId}
                                onValueChange={(val) => {
                                    setOrderClienteId(val);
                                    const found = clientesRaw.find((c) => c.id === val);
                                    if (found) {
                                        setOrderClienteNome(found.nome);
                                        setOrderClienteTel(found.telefone || "");
                                    }
                                }}
                            >
                                <Picker.Item label="Cliente avulso (digitar abaixo)" value="" />
                                {clientesRaw.map((c) => (
                                    <Picker.Item key={c.id} label={c.nome} value={c.id} />
                                ))}
                            </Picker>
                        </View>
                    </>
                ) : null}

                {!orderClienteId ? (
                    <>
                        <Text style={appStyles.fieldLabel}>Nome do cliente</Text>
                        <RenderInput
                            icon="person-outline"
                            placeholder="Ex: Maria da Silva"
                            value={orderClienteNome}
                            setValue={setOrderClienteNome}
                        />
                        <Text style={appStyles.fieldLabel}>WhatsApp do cliente (opcional)</Text>
                        <RenderInput
                            icon="call-outline"
                            placeholder="(DDD) 99999-9999"
                            value={orderClienteTel}
                            setValue={setOrderClienteTel}
                            keyboardType="phone-pad"
                        />
                    </>
                ) : null}

                <Text style={appStyles.fieldLabel}>Produto</Text>
                <RenderInput
                    icon="pricetag-outline"
                    placeholder="Ex: Ovos Caipiras, Mel 500g, Queijo Fresco"
                    value={orderProduto}
                    setValue={setOrderProduto}
                />

                <Text style={appStyles.fieldLabel}>Quantidade</Text>
                <RenderInput
                    icon="layers-outline"
                    placeholder="Ex: 3"
                    value={orderQtd}
                    setValue={setOrderQtd}
                    keyboardType="decimal-pad"
                />

                <Text style={appStyles.fieldLabel}>Unidade</Text>
                <RenderInput
                    icon="scale-outline"
                    placeholder="Ex: dúzia, pote, L, kg, unid."
                    value={orderUnidade}
                    setValue={setOrderUnidade}
                />

                <Text style={appStyles.fieldLabel}>Preço unitário (R$)</Text>
                <RenderInput
                    icon="cash-outline"
                    placeholder="Ex: 18,00"
                    value={orderPreco}
                    setValue={setOrderPreco}
                    keyboardType="decimal-pad"
                />

                <TouchableOpacity
                    style={styles.payToggleRow}
                    onPress={() => setOrderPago((p) => !p)}
                >
                    <Ionicons
                        name={orderPago ? "checkbox" : "square-outline"}
                        size={22}
                        color={orderPago ? palette.primary : palette.inkMuted}
                    />
                    <Text style={styles.payToggleText}>Marcar como já PAGO</Text>
                </TouchableOpacity>

                <Text style={appStyles.fieldLabel}>Observação (opcional)</Text>
                <RenderInput
                    icon="document-text-outline"
                    placeholder="Entrega sexta-feira à tarde"
                    value={orderObs}
                    setValue={setOrderObs}
                />

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setOrderModal(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={saving ? "Salvando..." : "Registrar venda"}
                        disabled={saving}
                        onPress={handleCreateOrder}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            {/* MODAL: NOVO CLIENTE CRM */}
            <CustomModal
                modalVisible={clientModal}
                setModalVisible={setClientModal}
                modalTitle="Novo Cliente (Mini-CRM)"
            >
                <Text style={appStyles.fieldLabel}>
                    CNPJ (opcional — preenche empresa via BrasilAPI)
                </Text>
                <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
                    <View style={{ flex: 1 }}>
                        <RenderInput
                            icon="business-outline"
                            placeholder="Somente números (14 dígitos)"
                            value={cliCnpj}
                            setValue={setCliCnpj}
                            keyboardType="number-pad"
                        />
                    </View>
                    <TouchableOpacity
                        style={styles.lookupBtn}
                        disabled={cliLookupBusy}
                        onPress={handleLookupClientCnpj}
                    >
                        <Text style={styles.lookupBtnText}>
                            {cliLookupBusy ? "..." : "CNPJ"}
                        </Text>
                    </TouchableOpacity>
                </View>

                <Text style={appStyles.fieldLabel}>CEP (opcional — busca endereço ViaCEP)</Text>
                <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
                    <View style={{ flex: 1 }}>
                        <RenderInput
                            icon="locate-outline"
                            placeholder="00000-000"
                            value={cliCep}
                            setValue={(v) => {
                                const fmt = formatCep(v);
                                setCliCep(fmt);
                                if (fmt.replace(/\D/g, "").length === 8) {
                                    handleLookupClientCep(fmt);
                                }
                            }}
                            keyboardType="number-pad"
                        />
                    </View>
                    <TouchableOpacity
                        style={styles.lookupBtn}
                        disabled={cliLookupBusy}
                        onPress={() => handleLookupClientCep()}
                    >
                        <Text style={styles.lookupBtnText}>CEP</Text>
                    </TouchableOpacity>
                </View>

                <Text style={appStyles.fieldLabel}>Nome do cliente</Text>
                <RenderInput
                    icon="person-outline"
                    placeholder="Ex: Padaria Pão Quente ou João Pereira"
                    value={cliNome}
                    setValue={setCliNome}
                />

                <Text style={appStyles.fieldLabel}>Telefone / WhatsApp</Text>
                <RenderInput
                    icon="call-outline"
                    placeholder="(DDD) 99999-9999"
                    value={cliTel}
                    setValue={setCliTel}
                    keyboardType="phone-pad"
                />

                <Text style={appStyles.fieldLabel}>E-mail (opcional)</Text>
                <RenderInput
                    icon="mail-outline"
                    placeholder="cliente@email.com.br"
                    value={cliEmail}
                    setValue={setCliEmail}
                    keyboardType="email-address"
                />

                <Text style={appStyles.fieldLabel}>Cidade / Bairro (opcional)</Text>
                <RenderInput
                    icon="location-outline"
                    placeholder="Ex: Centro"
                    value={cliCidade}
                    setValue={setCliCidade}
                />

                <Text style={appStyles.fieldLabel}>Preferências de compra (opcional)</Text>
                <RenderInput
                    icon="heart-outline"
                    placeholder="Ex: Compra 2 dúzias de ovos toda quarta-feira"
                    value={cliPref}
                    setValue={setCliPref}
                />

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setClientModal(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={saving ? "Salvando..." : "Salvar cliente"}
                        disabled={saving}
                        onPress={handleCreateClient}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            {/* MODAL: NOVO PRODUTO / FILHOTE NA LOJA ONLINE */}
            <CustomModal
                modalVisible={storeProdModal}
                setModalVisible={setStoreProdModal}
                modalTitle="Adicionar à Vitrine / Loja Online"
            >
                <Text style={appStyles.fieldLabel}>Tipo de anúncio</Text>
                <View style={appStyles.pickerContainer}>
                    <Picker
                        selectedValue={spCategoria}
                        onValueChange={(val) => {
                            setSpCategoria(val);
                            if (val === "filhote") setSpUnidade("filhote");
                        }}
                    >
                        <Picker.Item label="Produto (Ovos, Mel, Leite, Queijo...)" value="producao" />
                        <Picker.Item label="Filhote / Animal do Plantel (com EMS/Raça)" value="filhote" />
                    </Picker>
                </View>

                <Text style={appStyles.fieldLabel}>
                    {spCategoria === "filhote" ? "Nome / Raça do filhote" : "Nome do produto"}
                </Text>
                <RenderInput
                    icon="pricetag-outline"
                    placeholder={
                        spCategoria === "filhote"
                            ? "Ex: Filhote British Shorthair Macho"
                            : "Ex: Ovos Caipiras Frescos (12 unid.)"
                    }
                    value={spNome}
                    setValue={setSpNome}
                />

                {spCategoria === "filhote" ? (
                    <>
                        <Text style={appStyles.fieldLabel}>Código EMS / Pedigree (opcional)</Text>
                        <RenderInput
                            icon="sparkles-outline"
                            placeholder="Ex: BSH n 62 (FIFe)"
                            value={spEmsCode}
                            setValue={setSpEmsCode}
                        />
                    </>
                ) : null}

                <Text style={appStyles.fieldLabel}>Preço (R$)</Text>
                <RenderInput
                    icon="cash-outline"
                    placeholder="Ex: 16,00"
                    value={spPreco}
                    setValue={setSpPreco}
                    keyboardType="decimal-pad"
                />

                <Text style={appStyles.fieldLabel}>Unidade</Text>
                <RenderInput
                    icon="scale-outline"
                    placeholder="Ex: dúzia, pote 500g, litro, kg"
                    value={spUnidade}
                    setValue={setSpUnidade}
                />

                <Text style={appStyles.fieldLabel}>Descrição curta (opcional)</Text>
                <RenderInput
                    icon="document-text-outline"
                    placeholder="Colhidos hoje, criação livre no pasto"
                    value={spDesc}
                    setValue={setSpDesc}
                />

                <View style={appStyles.modalActionsButtons}>
                    <CustomButton
                        buttonText="Cancelar"
                        onPress={() => setStoreProdModal(false)}
                        customTouchableStyle={appStyles.customTouchableStyleCancel}
                        customButtonStyle={appStyles.customButtonStyleCancel}
                    />
                    <CustomButton
                        buttonText={saving ? "Publicando..." : "Adicionar à loja"}
                        disabled={saving}
                        onPress={handleAddStoreProduct}
                        customTouchableStyle={appStyles.customTouchableStyleSubmit}
                        customButtonStyle={appStyles.customButtonStyleSubmit}
                    />
                </View>
            </CustomModal>

            <PublishMarketplaceModal
                modalVisible={marketPubModal}
                setModalVisible={setMarketPubModal}
                mode="product"
                farm={farm}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    scrollContent: {
        paddingBottom: 60,
        maxWidth: 920,
        width: "100%",
        alignSelf: "center",
    },
    statsBanner: {
        backgroundColor: palette.primary,
        borderRadius: radius.xl,
        padding: spacing.lg,
        marginBottom: spacing.md,
        ...shadows.card,
    },
    statsTopRow: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: 10,
    },
    statBlock: {
        flex: 1,
        alignItems: "center",
    },
    statLabel: {
        fontSize: 12,
        fontWeight: "600",
        color: "rgba(255,255,255,0.85)",
    },
    statValue: {
        fontSize: 21,
        fontWeight: "800",
        color: palette.inkInverse,
        marginTop: 2,
    },
    statDivider: {
        width: 1,
        height: 36,
        backgroundColor: "rgba(255,255,255,0.22)",
    },
    statsBottomRow: {
        flexDirection: "row",
        justifyContent: "space-around",
        backgroundColor: "rgba(255,255,255,0.13)",
        borderRadius: radius.md,
        paddingVertical: 8,
        paddingHorizontal: 6,
    },
    statMini: {
        fontSize: 11,
        fontWeight: "700",
        color: palette.inkInverse,
    },
    pdfBannerBtn: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        marginTop: 10,
        paddingVertical: 8,
        borderRadius: radius.pill,
        backgroundColor: "rgba(255,255,255,0.18)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.28)",
    },
    pdfBannerBtnText: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.inkInverse,
    },
    subTabBar: {
        flexDirection: "row",
        gap: 8,
        marginBottom: spacing.md,
    },
    subTabPill: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingVertical: 10,
        borderRadius: radius.pill,
        backgroundColor: palette.surface,
        borderWidth: 1,
        borderColor: palette.border,
    },
    subTabPillActive: {
        backgroundColor: palette.primary,
        borderColor: palette.primary,
    },
    subTabText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.inkSecondary,
    },
    subTabTextActive: {
        color: palette.inkInverse,
    },
    card: {
        backgroundColor: palette.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        marginBottom: spacing.sm,
        borderWidth: 1,
        borderColor: palette.border,
        ...shadows.card,
    },
    cardHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
    },
    cardTitle: {
        fontSize: 15,
        fontWeight: "800",
        color: palette.ink,
    },
    itemMeta: {
        fontSize: 12,
        color: palette.inkSecondary,
        marginTop: 2,
    },
    itemObs: {
        fontSize: 12,
        color: palette.inkMuted,
        fontStyle: "italic",
        marginTop: 6,
    },
    orderPrice: {
        fontSize: 16,
        fontWeight: "800",
        color: palette.primary,
    },
    orderActionsRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
    },
    statusPill: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.pill,
    },
    statusPillText: {
        fontSize: 11,
        fontWeight: "800",
    },
    iconSquareBtn: {
        width: 32,
        height: 32,
        borderRadius: radius.sm,
        alignItems: "center",
        justifyContent: "center",
    },
    clientFooterRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
    },
    contactPill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: radius.pill,
    },
    contactText: {
        fontSize: 12,
        fontWeight: "700",
    },
    qrSection: {
        alignItems: "center",
        marginTop: spacing.md,
        paddingTop: spacing.md,
        borderTopWidth: 1,
        borderTopColor: palette.surfaceMuted,
        gap: 10,
    },
    storeUrlText: {
        fontSize: 12,
        color: palette.inkSecondary,
        backgroundColor: palette.canvas,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: palette.border,
    },
    qrActionsRow: {
        flexDirection: "row",
        gap: 10,
        width: "100%",
    },
    syncLinkBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingVertical: 6,
    },
    syncLinkText: {
        fontSize: 12,
        fontWeight: "700",
        color: palette.primary,
    },
    catalogHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 6,
        marginBottom: 8,
    },
    addChipBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: palette.primarySoft,
        borderWidth: 1,
        borderColor: palette.primaryBorder,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: radius.pill,
    },
    addChipText: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.primary,
    },
    payToggleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: spacing.md,
    },
    payToggleText: {
        fontSize: 14,
        fontWeight: "700",
        color: palette.ink,
    },
    lookupBtn: {
        height: 50,
        paddingHorizontal: 14,
        borderRadius: radius.md,
        backgroundColor: palette.primary,
        alignItems: "center",
        justifyContent: "center",
    },
    lookupBtnText: {
        fontSize: 12,
        fontWeight: "800",
        color: palette.inkInverse,
    },
});
