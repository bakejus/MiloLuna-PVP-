const {
    DISPLAY_NAME_ERROR,
    DISPLAY_NAME_REQUIRED_ERROR,
    normalizeDisplayName,
    validateDisplayName,
} = require("../src/utils/profileValidation");

describe("profile validation", () => {
    test("normalizes extra whitespace", () => {
        expect(normalizeDisplayName("  Ona   Petraite  ")).toBe("Ona Petraite");
    });

    test("accepts normal display names", () => {
        expect(validateDisplayName("Ona Petraite", { required: true })).toBeNull();
        expect(validateDisplayName("Anne-Marie O'Neill", { required: true })).toBeNull();
    });

    test("rejects empty required display names", () => {
        expect(validateDisplayName("   ", { required: true })).toBe(DISPLAY_NAME_REQUIRED_ERROR);
    });

    test("rejects injection-shaped display names", () => {
        expect(validateDisplayName("' OR '1'='1';--", { required: true })).toBe(DISPLAY_NAME_ERROR);
    });

    test("rejects overly long display names", () => {
        expect(validateDisplayName("A".repeat(61), { required: true })).toBe(DISPLAY_NAME_ERROR);
    });
});
