import { Dimensions, View, Text } from "react-native";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useState, useCallback, useMemo } from "react";
import { TabView, TabBar } from "react-native-tab-view";
import ListRoute from "../../components/routes/ListRoute";
import ProductionBatchesRoute from "../../components/routes/ProductionBatchesRoute";
import SalesStoreRoute from "../../components/routes/SalesStoreRoute";
import FieldMapRoute from "../../components/routes/FieldMapRoute";
import InventoryProtocolsRoute from "../../components/routes/InventoryProtocolsRoute";
import MovementsRoute from "../../components/routes/MovementsRoute";
import ManagerialRoute from "../../components/routes/ManagerialRoute";
import MetricsRoute from "../../components/routes/MetricsRoute";
import ReportsRoute from "../../components/routes/ReportsRoute";
import SkeletonList from "../../components/ui/SkeletonCard";
import { PageTransition } from "../../components/ui/PageTransition";
import { accountRef, readAccount } from "@/src/offline/runtimeSync";
import { useAuth } from "@/contexts/AuthContext";
import { tabViewStyles, appStyles } from "../../styles/app";
import { useFocusEffect } from "@react-navigation/native";
import { AlertMessage } from "../../functions/Alert";

function Animals() {
    const { user, loading, dataVersion } = useAuth();
    const { id } = useLocalSearchParams();
    const navigation = useNavigation();
    const [filteredAnimals, setFilteredAnimals] = useState([]);
    const [farm, setFarm] = useState(null);
    const [dataLoading, setDataLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [index, setIndex] = useState(0);
    const [routes] = useState([
        { key: "list", title: "Plantel" },
        { key: "production", title: "Produção & Lotes" },
        { key: "sales", title: "Vendas & Loja" },
        { key: "fieldMap", title: "Campo & Mapa" },
        { key: "manejo", title: "Manejo" },
        { key: "movements", title: "Movimentações" },
        { key: "managerial", title: "Gerencial" },
        { key: "metrics", title: "Indicadores" },
        { key: "reports", title: "Relatórios" },
    ]);

    const activeAnimals = useMemo(
        () => filteredAnimals.filter((a) => a.status !== "obito"),
        [filteredAnimals]
    );

    useEffect(() => {
        navigation.setOptions({
            title: farm?.nome || "Fazenda",
        });
    }, [farm?.nome, navigation]);

    const fetchData = useCallback(
        async (isPullRefresh = false) => {
            if (!user || !id) {
                setDataLoading(false);
                setRefreshing(false);
                return;
            }

            if (isPullRefresh) setRefreshing(true);
            try {
                const userDoc = accountRef(user.uid);
                const userSnapshot = await readAccount(userDoc);
                const userData = userSnapshot.data() || {};
                const allAnimals = userData.animais || [];
                const farmAnimals = allAnimals.filter((animal) => animal.farmId === id);
                const currentFarm = (userData.fazendas || []).find((f) => f.id === id) || null;

                setFilteredAnimals(farmAnimals);
                setFarm(currentFarm);
            } catch (error) {
                console.error("Erro ao carregar animais:", error);
                AlertMessage(`Erro ao carregar animais: ${error.message}`);
            } finally {
                setDataLoading(false);
                setRefreshing(false);
            }
        },
        [user, id]
    );

    useFocusEffect(
        useCallback(() => {
            fetchData();
        }, [fetchData])
    );

    useEffect(() => { fetchData(); }, [dataVersion, fetchData]);

    const renderScene = ({ route }) => {
        switch (route.key) {
            case "list":
                return (
                    <ListRoute
                        filteredAnimals={filteredAnimals}
                        setFilteredAnimals={setFilteredAnimals}
                        farmId={id}
                        farm={farm}
                        onFarmUpdated={setFarm}
                        refreshing={refreshing}
                        onRefresh={() => fetchData(true)}
                    />
                );
            case "production":
                return (
                    <ProductionBatchesRoute
                        farmId={id}
                        farm={farm}
                        onFarmUpdated={setFarm}
                    />
                );
            case "sales":
                return (
                    <SalesStoreRoute
                        farmId={id}
                        farm={farm}
                        onFarmUpdated={setFarm}
                    />
                );
            case "fieldMap":
                return (
                    <FieldMapRoute
                        farmId={id}
                        farm={farm}
                        filteredAnimals={filteredAnimals}
                        setFilteredAnimals={setFilteredAnimals}
                        onFarmUpdated={setFarm}
                    />
                );
            case "manejo":
                return (
                    <InventoryProtocolsRoute
                        farmId={id}
                        farm={farm}
                        filteredAnimals={activeAnimals}
                        setFilteredAnimals={setFilteredAnimals}
                        onFarmUpdated={setFarm}
                    />
                );
            case "movements":
                return (
                    <MovementsRoute
                        farmId={id}
                        farm={farm}
                        filteredAnimals={activeAnimals}
                        setFilteredAnimals={setFilteredAnimals}
                        onFarmUpdated={setFarm}
                        refreshing={refreshing}
                        onRefresh={() => fetchData(true)}
                    />
                );
            case "managerial":
                return (
                    <ManagerialRoute
                        farmId={id}
                        farm={farm}
                        filteredAnimals={activeAnimals}
                        onFarmUpdated={setFarm}
                    />
                );
            case "metrics":
                return <MetricsRoute filteredAnimals={activeAnimals} farm={farm} />;
            case "reports":
                return <ReportsRoute farm={farm} filteredAnimals={activeAnimals} />;
            default:
                return (
                    <View style={appStyles.container}>
                        <Text>Rota inválida.</Text>
                    </View>
                );
        }
    };

    if (loading || dataLoading) {
        return (
            <View style={appStyles.container}>
                <SkeletonList count={4} />
            </View>
        );
    }

    return (
        <PageTransition duration={240} distance={10}>
            <TabView
                navigationState={{ index, routes }}
                renderScene={renderScene}
                onIndexChange={setIndex}
                lazy
                lazyPreloadDistance={0}
                renderLazyPlaceholder={() => (
                    <View style={appStyles.container}>
                        <SkeletonList count={3} />
                    </View>
                )}
                initialLayout={{ width: Dimensions.get("window").width }}
                renderTabBar={(props) => (
                    <TabBar
                        {...props}
                        scrollEnabled
                        tabStyle={{ width: "auto", paddingHorizontal: 14 }}
                        indicatorStyle={tabViewStyles.indicatorStyle}
                        style={tabViewStyles.tabBarStyle}
                        labelStyle={tabViewStyles.labelStyle}
                        activeColor="#FFFFFF"
                        inactiveColor="rgba(255,255,255,0.68)"
                    />
                )}
            />
        </PageTransition>
    );
}

export default Animals;
