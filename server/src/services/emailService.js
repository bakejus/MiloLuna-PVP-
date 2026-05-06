const { Resend } = require("resend");

const resend = new Resend(process.env.RESEND_API_KEY);

async function sendVerificationEmail(email, token) {
    const verifyUrl = `${process.env.CLIENT_URL}/verify-email/${token}`;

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

module.exports = { sendVerificationEmail };
