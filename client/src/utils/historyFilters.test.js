const {
    matchesSearch,
    matchesPetFilter,
    matchesDateFilter,
} = require("./historyFilters");

describe("history filters", () => {

    test("search matches title", () => {
        const chat = {
            title: "Kačių maistas"
        };

        expect(matchesSearch(chat, "kačių")).toBe(true);
    });

    test("pet filter matches selected pet", () => {
        const chat = {
            selectedPetIndexes: [1]
        };

        expect(matchesPetFilter(chat, ["1"])).toBe(true);
    });

    test("date filter matches today", () => {
        const chat = {
            createdAt: new Date().toISOString()
        };

        expect(matchesDateFilter(chat, "today")).toBe(true);
    });

});
