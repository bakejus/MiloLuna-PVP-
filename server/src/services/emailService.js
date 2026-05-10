const { Resend } = require("resend");

const resend = new Resend(process.env.RESEND_API_KEY);

function normalizeBaseUrl(value) {
    const rawValue = String(value || "").trim();
    if (!rawValue) {
        return "";
    }

    return rawValue.replace(/\/+$/, "");
}

function getAllowedClientUrls() {
    const clientPort = process.env.CLIENT_PORT || 5173;

    return [
        process.env.CLIENT_URL,
        `http://localhost:${clientPort}`,
        `http://127.0.0.1:${clientPort}`,
    ]
        .map(normalizeBaseUrl)
        .filter(Boolean);
}

function getDefaultClientUrl() {
    return normalizeBaseUrl(process.env.CLIENT_URL) || `http://localhost:${process.env.CLIENT_PORT || 5173}`;
}

function getVerificationClientUrl(req) {
    const requestOrigin = normalizeBaseUrl(req?.get?.("origin") || req?.headers?.origin);

    if (requestOrigin && getAllowedClientUrls().includes(requestOrigin)) {
        return requestOrigin;
    }

    return getDefaultClientUrl();
}

async function sendVerificationEmail(email, token, options = {}) {
    const clientUrl = normalizeBaseUrl(options.clientUrl) || getDefaultClientUrl();
    const verifyUrl = `${clientUrl}/verify-email/${encodeURIComponent(token)}`;

    await resend.emails.send({
        from: "Milo & Luna <noreply@miloluna.lt>",
        to: email,
        subject: "Patvirtink savo el. paštą",
        html: `
            <div style="font-family: Arial, sans-serif;">
                <h2>Patvirtink savo paskyrą</h2>

                <p>Paspausk mygtuką žemiau:</p>

                <a
                    href="${verifyUrl}"
                    style="
                        display:inline-block;
                        padding:12px 20px;
                        background:#c68b3c;
                        color:black;
                        text-decoration:none;
                        border-radius:8px;
                        font-weight:bold;
                    "
                >
                    Patvirtinti el. paštą
                </a>

                <p style="margin-top:20px;">
                    Jei nesiregistravote — ignoruokite šį laišką.
                </p>
            </div>
        `,
    });
}

async function sendPasswordResetEmail(email, token) {
    const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
    const resetUrl = `${clientUrl}/reset-password/${token}`;

    console.log("Sending password reset email to:", email);
    console.log("Reset URL:", resetUrl);


    const result = await resend.emails.send({
        from: "Milo & Luna <noreply@miloluna.lt>",
        to: email,
        subject: "Slaptažodžio atkūrimas",
        html: `
            <h2>Slaptažodžio atkūrimas</h2>
            <p>Paspauskite nuorodą:</p>
            <a href="${resetUrl}">${resetUrl}</a>
            <p>Nuoroda galioja 1 valandą.</p>
        `,
    });

    console.log("Resend password reset result:", result);
    return result;
}

module.exports = { sendVerificationEmail, getVerificationClientUrl, sendPasswordResetEmail };
