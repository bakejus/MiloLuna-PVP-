const { getJwtSecret } = require("../src/config/security");

describe("getJwtSecret", () => {
    const originalSecret = process.env.JWT_SECRET;

    afterEach(() => {
        process.env.JWT_SECRET = originalSecret;
    });

    test("throws when secret missing", () => {
        delete process.env.JWT_SECRET;

        expect(() => getJwtSecret()).toThrow("JWT_SECRET is not set");
    });

    test("throws when secret too short", () => {
        process.env.JWT_SECRET = "short";

        expect(() => getJwtSecret()).toThrow("JWT_SECRET must be at least 32 characters");
    });

    test("returns secret when valid", () => {
        process.env.JWT_SECRET = "a".repeat(32);

        expect(getJwtSecret()).toBe("a".repeat(32));
    });
});
