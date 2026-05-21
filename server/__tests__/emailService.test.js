let mockSend;

jest.mock("resend", () => {
    mockSend = jest.fn().mockResolvedValue({ id: "mock-id" });
    return {
        Resend: jest.fn(() => ({
            emails: {
                send: mockSend,
            },
        })),
    };
});

describe("emailService", () => {
    const originalClientUrl = process.env.CLIENT_URL;
    const originalClientPort = process.env.CLIENT_PORT;

    beforeEach(() => {
        jest.resetModules();
        if (mockSend) {
            mockSend.mockClear();
        }
        process.env.CLIENT_URL = "http://localhost:5173";
        process.env.CLIENT_PORT = "5173";
    });

    afterEach(() => {
        process.env.CLIENT_URL = originalClientUrl;
        process.env.CLIENT_PORT = originalClientPort;
    });

    test("getVerificationClientUrl returns allowed origin", () => {
        const { getVerificationClientUrl } = require("../src/services/emailService");

        const req = {
            get: () => "http://localhost:5173",
        };

        expect(getVerificationClientUrl(req)).toBe("http://localhost:5173");
    });

    test("getVerificationClientUrl falls back to default", () => {
        const { getVerificationClientUrl } = require("../src/services/emailService");

        const req = {
            headers: { origin: "http://malicious.example" },
        };

        expect(getVerificationClientUrl(req)).toBe("http://localhost:5173");
    });

    test("sendVerificationEmail builds verify link and sends email", async () => {
        const { sendVerificationEmail } = require("../src/services/emailService");

        await sendVerificationEmail("user@example.com", "token value", {
            clientUrl: "http://client.test/",
        });

        const payload = mockSend.mock.calls[0][0];
        expect(payload.to).toBe("user@example.com");
        expect(payload.subject).toBe("Patvirtink savo el. paštą");
        expect(payload.html).toContain("http://client.test/verify-email/token%20value");
    });

    test("sendPasswordResetEmail uses CLIENT_URL for reset link", async () => {
        const { sendPasswordResetEmail } = require("../src/services/emailService");

        await sendPasswordResetEmail("user@example.com", "reset-token");

        const payload = mockSend.mock.calls[0][0];
        expect(payload.to).toBe("user@example.com");
        expect(payload.subject).toBe("Slaptažodžio atkūrimas");
        expect(payload.html).toContain("http://localhost:5173/reset-password/reset-token");
    });
});
