process.env.NODE_ENV = "test";
process.env.RESEND_API_KEY = "test_key";
process.env.JWT_SECRET = "testsecret123456789012345678901234";
process.env.CLIENT_URL = "http://localhost:5173";

jest.mock("../src/models/user", () => ({
    User: {
        findOne: jest.fn(),
    },
}));

const request = require("supertest");
const app = require("../server");
const { User } = require("../src/models/user");

describe("Authentication routes", () => {

    test("register fails with weak password", async () => {
        const response = await request(app)
            .post("/auth/register")
            .send({
                name: "Test",
                email: "test@test.com",
                password: "abc",
                privacyPolicyAccepted: true
            });

        expect(response.statusCode).toBe(400);
    });

    test("register fails without privacy policy", async () => {
        const response = await request(app)
            .post("/auth/register")
            .send({
                name: "Test",
                email: "test2@test.com",
                password: "Abc123",
                privacyPolicyAccepted: false
            });

        expect(response.statusCode).toBe(400);
    });

    test("login fails with missing password", async () => {
        const response = await request(app)
            .post("/auth/login")
            .send({
                email: "test@test.com"
            });

        expect(response.statusCode).toBe(400);
    });

    test("login fails with wrong credentials", async () => {
        User.findOne.mockResolvedValue(null);

        const response = await request(app)
            .post("/auth/login")
            .send({
                email: "wrong@test.com",
                password: "Wrong123"
            });

        expect(response.statusCode).toBe(400);
    });

    test("profile endpoint requires auth", async () => {
        const response = await request(app)
            .get("/auth/profile");

        expect(response.statusCode).toBe(401);
    });

});
