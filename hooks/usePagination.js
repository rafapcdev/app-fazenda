import { useState, useMemo, useCallback, useEffect } from "react";

/**
 * Hook reutilizável de paginação incremental + lazy loading para FlatList.
 *
 * Boas práticas aplicadas:
 * - Renderiza apenas `pageSize` itens inicialmente (reduz tempo de montagem e uso de memória)
 * - Carrega o próximo lote sob demanda (`onEndReached` ou botão "Carregar mais")
 * - Evita disparos duplicados com trava `isLoadingMore`
 * - Reinicia automaticamente para a página 1 quando filtros/busca mudam (`resetKey`)
 */
export function usePagination(items = [], { pageSize = 10, resetKey = "" } = {}) {
    const [page, setPage] = useState(1);
    const [isLoadingMore, setIsLoadingMore] = useState(false);

    useEffect(() => {
        setPage(1);
    }, [resetKey, pageSize]);

    const totalCount = Array.isArray(items) ? items.length : 0;

    const visibleItems = useMemo(() => {
        if (!Array.isArray(items)) return [];
        return items.slice(0, page * pageSize);
    }, [items, page, pageSize]);

    const hasMore = visibleItems.length < totalCount;

    const loadMore = useCallback(() => {
        if (!hasMore || isLoadingMore) return;
        setIsLoadingMore(true);
        // Micro-yield para permitir feedback visual fluido sem bloquear o scroll da FlatList
        setTimeout(() => {
            setPage((prev) => prev + 1);
            setIsLoadingMore(false);
        }, 120);
    }, [hasMore, isLoadingMore]);

    const resetPagination = useCallback(() => {
        setPage(1);
        setIsLoadingMore(false);
    }, []);

    return {
        visibleItems,
        page,
        pageSize,
        totalCount,
        showingCount: visibleItems.length,
        hasMore,
        isLoadingMore,
        loadMore,
        resetPagination,
    };
}
