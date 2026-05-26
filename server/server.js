const express = require('express');
const path = require("path");

require('dotenv').config({ path: '../../.env' }); // Load environment variables from .env file
// cors for client
const cors = require('cors');
const app = express();
const PORT = process.env.SERVER_PORT || 3000;
const connectDB = require('./src/repository/db');
const { getJwtSecret } = require('./src/config/security');
const { createRateLimiter } = require('./src/middleware/rateLimit');

if (process.env.NODE_ENV !== "test") {
    getJwtSecret();
}

const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: "Per daug bandymų. Bandykite vėliau.",
});
const analysisRateLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 100,
    message: "Per daug analizės užklausų. Bandykite vėliau.",
});

const corsOptions = {
    origin: [
        `http://localhost:${process.env.CLIENT_PORT || 5173}`,
        `http://127.0.0.1:${process.env.CLIENT_PORT || 5173}`,
        `http://client:${process.env.CLIENT_PORT || 5173}`,
        process.env.CLIENT_URL,
    ].filter(Boolean),
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
};

app.use(cors(corsOptions));
app.use(express.json());

app.use(
    "/uploads",
    express.static(path.join(__dirname, "uploads"))
);

app.use('/auth/login', authRateLimiter);
app.use('/auth/register', authRateLimiter);
app.use('/auth/forgot-password', authRateLimiter);
app.use('/auth/reset-password', authRateLimiter);
app.use('/analyzeText', analysisRateLimiter);
app.use('/analyzeImage', analysisRateLimiter);

app.use('/analyzeText', require('./src/routes/analyzeText'));
app.use('/analyzeImage', require('./src/routes/analyzeImage'));
app.use('/auth', require('./src/routes/handleLoginRegister').router);
app.use('/admin', require('./src/routes/admin'));
app.use('/analysisHistory', require('./src/routes/analysisHistory'));
app.use('/api/sources', require('./src/routes/sources'));

app.get('/', (req, res) => {
    res.send('Hello, World from server!');
});

app.use((err, req, res, next) => {
    console.error("Unhandled server error:", err);

    if (res.headersSent) {
        return next(err);
    }

    const status = Number(err?.status || err?.statusCode) || 500;
    const message = typeof err?.message === "string" && err.message.trim()
        ? err.message.trim()
        : "Internal server error";

    return res.status(status).json({ error: message });
});

if (process.env.NODE_ENV !== "test") {
    connectDB()
        .then(() => {
            app.listen(PORT, "0.0.0.0", () => {
                console.log(`Server is running on port ${PORT}`);
            });
        })
        .catch((err) => {
            console.error("❌ MongoDB connection error:", err);
            process.exit(1);
        });
}

module.exports = app;

