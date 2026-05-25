const {
    matchesSearch,
    matchesPetFilter,
    matchesDateFilter,
} = require("./historyFilters");

describe("history filters", () => {
    beforeAll(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(2024, 4, 15, 12, 0, 0));
    });

    afterAll(() => {
        jest.useRealTimers();
    });

    test("search matches title", () => {
        const chat = {
            title: "Kačių maistas"
        };

        expect(matchesSearch(chat, "kačių")).toBe(true);
    });

    test("search matches input text", () => {
        const chat = {
            inputText: "Skanus antienos receptas"
        };

        expect(matchesSearch(chat, "antienos")).toBe(true);
    });

    test("search returns true on empty query", () => {
        const chat = {
            title: "Bet kas"
        };

        expect(matchesSearch(chat, "   ")).toBe(true);
    });

    test("search returns false when no fields match", () => {
        const chat = {
            title: "Katės",
            inputText: "Vištiena",
            ocrText: "Veterinaras"
        };

        expect(matchesSearch(chat, "šuo")).toBe(false);
    });

    test("pet filter matches selected pet", () => {
        const chat = {
            selectedPetIndexes: [1]
        };

        expect(matchesPetFilter(chat, ["1"])).toBe(true);
    });

    test("pet filter returns true when no selection", () => {
        const chat = {
            selectedPetIndexes: [2]
        };

        expect(matchesPetFilter(chat, [])).toBe(true);
    });

    test("pet filter returns true for all-scope", () => {
        const chat = {
            petScope: "all"
        };

        expect(matchesPetFilter(chat, ["3"])).toBe(true);
    });

    test("pet filter returns false when selection not included", () => {
        const chat = {
            selectedPetIndexes: [1, 2]
        };

        expect(matchesPetFilter(chat, ["3"])).toBe(false);
    });

    test("date filter matches today", () => {
        const chat = {
            createdAt: new Date().toISOString()
        };

        expect(matchesDateFilter(chat, "today")).toBe(true);
    });

    test("date filter returns false on invalid date", () => {
        const chat = {
            createdAt: "not-a-date"
        };

        expect(matchesDateFilter(chat, "today")).toBe(false);
    });

    test("date filter matches last week", () => {
        const chat = {
            createdAt: new Date(2024, 4, 12, 9, 0, 0).toISOString()
        };

        expect(matchesDateFilter(chat, "week")).toBe(true);
    });

    test("date filter excludes older than week", () => {
        const chat = {
            createdAt: new Date(2024, 4, 1, 9, 0, 0).toISOString()
        };

        expect(matchesDateFilter(chat, "week")).toBe(false);
    });

});
