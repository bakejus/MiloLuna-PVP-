const { createRateLimiter } = require("../src/middleware/rateLimit");

function createRes() {
    return {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
    };
}

describe("rate limiter", () => {
    test("allows requests within the limit and blocks above it", () => {
        const limiter = createRateLimiter({ windowMs: 1000, max: 2, message: "Too many" });
        const req = {
            method: "GET",
            headers: { "x-forwarded-for": "1.1.1.1" },
            baseUrl: "/auth",
        };
        const res = createRes();
        const next = jest.fn();

        jest.spyOn(Date, "now").mockReturnValue(1000);

        limiter(req, res, next);
        limiter(req, res, next);
        limiter(req, res, next);

        expect(next).toHaveBeenCalledTimes(2);
        expect(res.set).toHaveBeenCalledWith("Retry-After", expect.any(String));
        expect(res.status).toHaveBeenCalledWith(429);
        expect(res.json).toHaveBeenCalledWith({ error: "Too many" });

        Date.now.mockRestore();
    });

    test("resets counts after window expires", () => {
        const limiter = createRateLimiter({ windowMs: 1000, max: 1 });
        const req = {
            method: "GET",
            headers: { "x-forwarded-for": "2.2.2.2" },
            path: "/analyzeText",
        };
        const res = createRes();
        const next = jest.fn();

        const nowSpy = jest.spyOn(Date, "now");
        nowSpy.mockReturnValue(0);

        limiter(req, res, next);
        limiter(req, res, next);

        expect(res.status).toHaveBeenCalledWith(429);

        nowSpy.mockReturnValue(2000);
        limiter(req, res, next);

        expect(next).toHaveBeenCalledTimes(2);

        nowSpy.mockRestore();
    });

    test("skips OPTIONS requests", () => {
        const limiter = createRateLimiter({ windowMs: 1000, max: 1 });
        const req = { method: "OPTIONS", headers: {}, path: "/auth" };
        const res = createRes();
        const next = jest.fn();

        limiter(req, res, next);

        expect(next).toHaveBeenCalled();
        expect(res.status).not.toHaveBeenCalled();
    });
});
