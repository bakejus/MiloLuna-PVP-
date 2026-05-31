const {
    applyScoreBaselineToDetailedAnalysis,
    collectRatedProductsFromPets,
    normalizeScoreBaseline,
} = require("../src/routes/analyzeText");

describe("detailed analysis score baseline", () => {
    test("normalizes rating and pet compatibility scores", () => {
        expect(normalizeScoreBaseline({
            rating: "7.6",
            pet_assessments: [
                { name: "Milo", type: "suo", compatibility_score: "4.4" },
                { name: "Luna", type: "kate", compatibility_score: 11 },
            ],
        })).toEqual({
            rating: 8,
            pet_assessments: [
                { name: "Milo", type: "suo", compatibility_score: 4 },
                { name: "Luna", type: "kate", compatibility_score: 10 },
            ],
            allergen_check: {
                pets: [],
            },
        });
    });

    test("keeps detailed analysis scores equal to the brief analysis baseline", () => {
        const detailedAnalysis = {
            rating: 3,
            pet_assessments: [
                { name: "Milo", type: "suo", warnings: ["new warning"], compatibility_score: 2 },
                { name: "Luna", type: "kate", warnings: [], compatibility_score: 10 },
            ],
            allergen_check: {
                checked: true,
                has_matches: true,
                pets: [
                    { name: "Milo", type: "suo", matched_allergens: ["chicken"], compatibility_score: 1 },
                    { name: "Luna", type: "kate", matched_allergens: [], compatibility_score: 9 },
                ],
            },
        };

        const result = applyScoreBaselineToDetailedAnalysis(detailedAnalysis, {
            rating: 8,
            pet_assessments: [
                { name: "Milo", type: "suo", compatibility_score: 6 },
                { name: "Luna", type: "kate", compatibility_score: 7 },
            ],
        });

        expect(result.rating).toBe(8);
        expect(result.pet_assessments.map((pet) => pet.compatibility_score)).toEqual([6, 7]);
        expect(result.allergen_check.pets.map((pet) => pet.compatibility_score)).toEqual([6, 7]);
    });

    test("omits numeric user ratings from saved product model context", () => {
        const products = collectRatedProductsFromPets([
            {
                name: "Milo",
                type: "suo",
                products: [
                    {
                        name: "Saved kibble",
                        rating: 2,
                        ratingReason: "Niežėjo oda",
                        components: ["chicken", "rice"],
                        addedAt: "2026-05-01T00:00:00.000Z",
                    },
                ],
            },
        ]);

        expect(products).toEqual([
            {
                name: "Saved kibble",
                ratingOutcome: "bad",
                ratingReason: "Niežėjo oda",
                components: ["chicken", "rice"],
                addedAt: "2026-05-01T00:00:00.000Z",
                petName: "Milo",
                petType: "suo",
            },
        ]);
        expect(products[0]).not.toHaveProperty("rating");
    });
});
