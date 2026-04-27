const express = require('express');

require('dotenv').config({ path: '../../.env' }); // Load environment variables from .env file
// cors for client
const cors = require('cors');
const app = express();
const PORT = process.env.SERVER_PORT || 3000;
const connectDB = require('./src/repository/db');

app.use(cors({
  origin: [
    `http://localhost:${process.env.CLIENT_PORT || 5173}`,
    `http://client:${process.env.CLIENT_PORT || 5173}`,
  ],
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  credentials: true
}));
// app.use(cors());
app.use(express.json());

app.use('/analyzeText', require('./src/routes/analyzeText'));
app.use('/analyzeImage', require('./src/routes/analyzeImage'));
app.use('/auth', require('./src/routes/handleLoginRegister'));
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

