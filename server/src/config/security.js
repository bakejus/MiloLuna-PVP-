function getJwtSecret() {
    const secret = String(process.env.JWT_SECRET || "").trim();
    if (!secret) {
        throw new Error("JWT_SECRET is not set");
    }

    if (secret.length < 32) {
        throw new Error("JWT_SECRET must be at least 32 characters");
    }

    return secret;
}

module.exports = { getJwtSecret };
