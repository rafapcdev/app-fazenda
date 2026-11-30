import React from "react";
import renderer, { act } from "react-test-renderer";
import { usePagination } from "../hooks/usePagination";

function makeItems(count) {
    return Array.from({ length: count }, (_, idx) => ({ id: `id-${idx + 1}`, nome: `Item ${idx + 1}` }));
}

function Harness({ items, pageSize, resetKey, onUpdate }) {
    const state = usePagination(items, { pageSize, resetKey });
    onUpdate(state);
    return null;
}

describe("Paginação Incremental e Lazy Loading (hooks/usePagination.js)", () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it("carrega apenas a primeira página inicialmente e avança sob demanda", () => {
        const items = makeItems(25);
        let latest;

        act(() => {
            renderer.create(
                <Harness items={items} pageSize={10} resetKey="" onUpdate={(s) => (latest = s)} />
            );
        });

        expect(latest.showingCount).toBe(10);
        expect(latest.totalCount).toBe(25);
        expect(latest.hasMore).toBe(true);

        // Carrega página 2
        act(() => {
            latest.loadMore();
            jest.advanceTimersByTime(150);
        });

        expect(latest.showingCount).toBe(20);
        expect(latest.hasMore).toBe(true);

        // Carrega página 3 (última)
        act(() => {
            latest.loadMore();
            jest.advanceTimersByTime(150);
        });

        expect(latest.showingCount).toBe(25);
        expect(latest.hasMore).toBe(false);
    });

    it("reinicia automaticamente para a página 1 quando busca/filtro muda", () => {
        const items = makeItems(30);
        let latest;
        let tree;

        act(() => {
            tree = renderer.create(
                <Harness
                    items={items}
                    pageSize={10}
                    resetKey="todos"
                    onUpdate={(s) => (latest = s)}
                />
            );
        });

        act(() => {
            latest.loadMore();
            jest.advanceTimersByTime(150);
        });
        expect(latest.showingCount).toBe(20);

        act(() => {
            tree.update(
                <Harness
                    items={items}
                    pageSize={10}
                    resetKey="prenhas"
                    onUpdate={(s) => (latest = s)}
                />
            );
        });

        expect(latest.showingCount).toBe(10);
        expect(latest.page).toBe(1);
    });
});
