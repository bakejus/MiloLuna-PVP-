const express = require('express');

require('dotenv').config({ path: '../../.env' }); // Load environment variables from .env file
// cors for client
const cors = require('cors');
const app = express();
const PORT = process.env.SERVER_PORT || 3000;
const connectDB = require('./src/db');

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

app.use('/analyze/text', require('./src/routes/analyzeText'));
app.use('/analyze/image', require('./src/routes/analyzeImage'));
app.use('/auth', require('./src/routes/auth'));

app.get('/', (req, res) => {
    res.send('Hello, World from server!');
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

