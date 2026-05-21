const jwt = require("jsonwebtoken");

jest.mock("jsonwebtoken");
jest.mock("../src/models/user", () => ({
    User: {
        findById: jest.fn(),
    },
}));
jest.mock("../src/config/security", () => ({
    getJwtSecret: jest.fn(() => "a".repeat(32)),
}));

const { User } = require("../src/models/user");
const {
    requireAuth,
    requireAdmin,
    attachUserIfPresent,
    getUserPlan,
    getUserRole,
} = require("../src/middleware/auth");

function createRes() {
    return {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
    };
}

function mockFindByIdLean(value) {
    User.findById.mockReturnValue({
        lean: jest.fn().mockResolvedValue(value),
    });
}

describe("auth middleware", () => {
    beforeEach(() => {
        jwt.verify.mockReset();
        User.findById.mockReset();
    });

    test("getUserPlan and getUserRole normalize values", () => {
        expect(getUserPlan({ plan: "paid" })).toBe("paid");
        expect(getUserPlan({ plan: "free" })).toBe("free");
        expect(getUserPlan(null)).toBe("free");

        expect(getUserRole({ role: "admin" })).toBe("admin");
        expect(getUserRole({ role: "user" })).toBe("user");
        expect(getUserRole(null)).toBe("user");
    });

    test("requireAuth rejects when auth header missing", async () => {
        const req = { headers: {} };
        const res = createRes();
        const next = jest.fn();

        await requireAuth(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({
            error: "Prisijunkite, kad galėtumėte tęsti.",
        });
        expect(next).not.toHaveBeenCalled();
    });

    test("requireAuth rejects on invalid token", async () => {
        const req = { headers: { authorization: "Bearer bad" } };
        const res = createRes();
        const next = jest.fn();

        jwt.verify.mockImplementation(() => {
            throw new Error("bad token");
        });

        await requireAuth(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({
            error: "Jūsų prisijungimo sesija baigėsi. Prisijunkite iš naujo.",
        });
        expect(next).not.toHaveBeenCalled();
    });

    test("requireAuth rejects when user not found", async () => {
        const req = { headers: { authorization: "Bearer token" } };
        const res = createRes();
        const next = jest.fn();

        jwt.verify.mockReturnValue({ userId: "user-1" });
        mockFindByIdLean(null);

        await requireAuth(req, res, next);

        expect(User.findById).toHaveBeenCalledWith("user-1");
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({
            error: "Vartotojas nerastas. Prisijunkite iš naujo.",
        });
        expect(next).not.toHaveBeenCalled();
    });

    test("requireAuth attaches normalized user and calls next", async () => {
        const req = { headers: { authorization: "Bearer token" } };
        const res = createRes();
        const next = jest.fn();

        jwt.verify.mockReturnValue({ userId: "user-1" });
        mockFindByIdLean({
            _id: "user-1",
            email: "test@example.com",
            plan: "paid",
            role: "admin",
        });

        await requireAuth(req, res, next);

        expect(req.user).toEqual({
            _id: "user-1",
            email: "test@example.com",
            plan: "paid",
            role: "admin",
        });
        expect(next).toHaveBeenCalled();
    });

    test("attachUserIfPresent skips when no token", async () => {
        const req = { headers: {} };
        const res = createRes();
        const next = jest.fn();

        await attachUserIfPresent(req, res, next);

        expect(next).toHaveBeenCalled();
        expect(req.user).toBeUndefined();
    });

    test("attachUserIfPresent ignores invalid token", async () => {
        const req = { headers: { authorization: "Bearer bad" } };
        const res = createRes();
        const next = jest.fn();

        jwt.verify.mockImplementation(() => {
            throw new Error("bad token");
        });

        await attachUserIfPresent(req, res, next);

        expect(next).toHaveBeenCalled();
        expect(req.user).toBeUndefined();
    });

    test("attachUserIfPresent attaches user when valid token", async () => {
        const req = { headers: { authorization: "Bearer token" } };
        const res = createRes();
        const next = jest.fn();

        jwt.verify.mockReturnValue({ userId: "user-2" });
        mockFindByIdLean({
            _id: "user-2",
            email: "user@example.com",
            plan: "free",
            role: "user",
        });

        await attachUserIfPresent(req, res, next);

        expect(req.user).toEqual({
            _id: "user-2",
            email: "user@example.com",
            plan: "free",
            role: "user",
        });
        expect(next).toHaveBeenCalled();
    });

    test("requireAdmin blocks non-admin", () => {
        const req = { user: { role: "user" } };
        const res = createRes();
        const next = jest.fn();

        requireAdmin(req, res, next);

        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith({
            error: "Neturite administratoriaus teisių.",
        });
        expect(next).not.toHaveBeenCalled();
    });

    test("requireAdmin allows admin", () => {
        const req = { user: { role: "admin" } };
        const res = createRes();
        const next = jest.fn();

        requireAdmin(req, res, next);

        expect(next).toHaveBeenCalled();
    });
});
