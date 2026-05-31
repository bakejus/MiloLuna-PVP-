const {
    applyScoreBaselineToDetailedAnalysis,
    collectRatedProductsFromPets,
    extractComponentsFromLabelText,
    mergeAnalysisComponents,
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

describe("component extraction cleanup", () => {
    test("repairs split OCR percentages and deduplicates bilingual ingredients", () => {
        const ocrText = [
            "vištiena 51,5 %",
            "galvijų odos 45 %",
            "krakmolas 2 %",
            "glicerinas 1 %",
            "druska 0,5 %",
            "chicken 51",
            "5 %",
            "rawhide 45 %",
            "starch 2%",
            "glycerin 1 %",
            "salt 0",
        ].join("\n");

        const modelComponents = [
            "vištiena 51,5 %",
            "galvijų odos 45 %",
            "krakmolas 2 %",
            "glicerinas 1 %",
            "druska 0,5 %",
            "chicken 51",
            "5 %",
            "rawhide 45 %",
            "starch 2%",
            "glycerin 1 %",
            "salt 0",
        ];

        expect(extractComponentsFromLabelText(ocrText)).toEqual([
            "vištiena 51,5%",
            "galvijų odos 45%",
            "krakmolas 2%",
            "glicerinas 1%",
            "druska 0,5%",
        ]);
        expect(mergeAnalysisComponents(modelComponents, ocrText)).toEqual([
            "vištiena 51,5%",
            "galvijų odos 45%",
            "krakmolas 2%",
            "glicerinas 1%",
            "druska 0,5%",
        ]);
    });

    test("deduplicates mixed Lithuanian and English composition fragments", () => {
        const ocrText = [
            "mėsa ir šalutiniai gyvūniniai produktai 78% (21% jautiena, 4% triušiena)",
            "sultinys",
            "ryžių miltai",
            "cukrinių runkelių griežiniai",
            "kviečių glitimas",
            "žolelių perdirbimo produktai 0,1% (tūmianai, šalavijai, petražolės, raudonėliai)",
            "kalcio jodatas",
            "vario (II) sulfatas",
            "mangano sulfatas",
            "cinko oksidas",
            "including 21%",
            "products from the processing of herbs 0,1%",
            "78% ingredients of animal origin in chunks",
            "meat and animal by-products",
            "including 21% beef",
            "4% rabbit",
            "broth",
            "rice flour",
        ].join("\n");

        const modelComponents = ocrText.split("\n");

        expect(extractComponentsFromLabelText(ocrText)).toEqual([
            "mėsa ir šalutiniai gyvūniniai produktai 78%",
            "jautiena 21%",
            "triušiena 4%",
            "žolelių perdirbimo produktai 0,1%",
        ]);
        expect(mergeAnalysisComponents(modelComponents, ocrText)).toEqual([
            "mėsa ir šalutiniai gyvūniniai produktai 78%",
            "jautiena 21%",
            "triušiena 4%",
            "sultinys",
            "ryžių miltai",
            "cukrinių runkelių griežiniai",
            "kviečių glitimas",
            "žolelių perdirbimo produktai 0,1%",
            "kalcio jodatas",
            "vario (II) sulfatas",
            "mangano sulfatas",
            "cinko oksidas",
        ]);
    });

    test("keeps English components when there is no Lithuanian duplicate", () => {
        const ocrText = [
            "Ingredients:",
            "meat and animal by-products 78% (21% beef, 4% rabbit)",
            "broth",
            "rice flour",
            "beet pulp",
            "wheat gluten",
            "products from the processing of herbs 0,1%",
        ].join("\n");

        const modelComponents = [
            "meat and animal by-products 78%",
            "beef 21%",
            "rabbit 4%",
            "broth",
            "rice flour",
            "beet pulp",
            "wheat gluten",
            "products from the processing of herbs 0,1%",
        ];

        expect(mergeAnalysisComponents(modelComponents, ocrText)).toEqual([
            "meat and animal by-products 78%",
            "beef 21%",
            "rabbit 4%",
            "broth",
            "rice flour",
            "beet pulp",
            "wheat gluten",
            "products from the processing of herbs 0,1%",
        ]);
    });
});
