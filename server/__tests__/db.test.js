jest.mock("mongoose", () => ({
    connect: jest.fn(),
    connection: { readyState: 0 },
}));

const mongoose = require("mongoose");
const connectDB = require("../src/repository/db");

describe("connectDB", () => {
    const originalUri = process.env.MONGO_URI;

    afterEach(() => {
        process.env.MONGO_URI = originalUri;
        mongoose.connect.mockClear();
        mongoose.connection.readyState = 0;
    });

    test("throws when MONGO_URI missing", async () => {
        delete process.env.MONGO_URI;

        await expect(connectDB()).rejects.toThrow(
            "MONGO_URI is not set in environment variables"
        );
    });

    test("returns early when already connected", async () => {
        process.env.MONGO_URI = "mongodb://localhost/test";
        mongoose.connection.readyState = 1;

        await connectDB();

        expect(mongoose.connect).not.toHaveBeenCalled();
    });

    test("connects when not connected", async () => {
        process.env.MONGO_URI = "mongodb://localhost/test";
        mongoose.connection.readyState = 0;

        await connectDB();

        expect(mongoose.connect).toHaveBeenCalledWith("mongodb://localhost/test");
    });
});
