function getClientIp(req) {
    return String(req.headers["x-forwarded-for"] || req.ip || "")
        .split(",")[0]
        .trim() || "unknown";
}

function createRateLimiter({ windowMs, max, message }) {
    const requestsByKey = new Map();

    return function rateLimit(req, res, next) {
        if (req.method === "OPTIONS") {
            return next();
        }

        const now = Date.now();
        const key = `${getClientIp(req)}:${req.baseUrl || req.path}`;
        const current = requestsByKey.get(key) || { count: 0, resetAt: now + windowMs };

        if (current.resetAt <= now) {
            current.count = 0;
            current.resetAt = now + windowMs;
        }

        current.count += 1;
        requestsByKey.set(key, current);

        if (current.count > max) {
            res.set("Retry-After", String(Math.ceil((current.resetAt - now) / 1000)));
            return res.status(429).json({ error: message || "Per daug užklausų. Bandykite vėliau." });
        }

        return next();
    };
}

module.exports = { createRateLimiter };
