# Milo & Luna

Milo & Luna is an AI-powered web application that helps pet owners make informed decisions about food and products for their dogs and cats. It analyzes product ingredients and delivers tailored recommendations based on individual pet profiles.

**Live Demo:** [miloluna.isk.ktu.lt](https://miloluna.isk.ktu.lt)

## Features

- **Flexible Product Analysis:** Analyze pet products via text input or uploaded images.
- **AI-Generated Insights:** View product ratings, ingredient breakdowns, potential risks, and recommendations.
- **Pet-Specific Personalization:** Tailor results to each pet's allergies, intolerances, and health conditions.
- **Profiles & History:** Manage pet profiles, save products, and search or filter past analyses.
- **Authentication & Accounts:** User registration, email verification, password recovery, and free/premium plans.
- **Admin Dashboard:** Manage users and system settings from a dedicated administration interface.
- **Customizable UI:** Responsive layout with multiple color themes.

## Tech Stack

| Component | Technologies |
| --- | --- |
| **Frontend** | React, Vite, CSS |
| **Backend** | Node.js, Express |
| **AI Service** | Python, FastAPI, Google Gemini |
| **Database** | MongoDB |
| **Authentication** | JWT, bcrypt |
| **Email Service** | Resend |
| **Deployment** | Docker, Docker Compose, Nginx |

## Architecture

The application runs as three core services:

- **Frontend (`client/`):** React + Vite web interface.
- **Backend (`server/`):** Express API handling authentication, user/pet data, and analysis requests.
- **AI Service (`model/`):** Python FastAPI service powered by Google Gemini and RAG documents for ingredient and product evaluation.

MongoDB stores application data, and Nginx handles request routing in deployment.

## Getting Started

### Prerequisites

- Docker and Docker Compose
- MongoDB connection URI
- Google Gemini API key and service account credentials
- Resend API key (for verification and password recovery emails)

### 1. Clone the Repository

```bash
git clone https://github.com/bakejus/MiloLuna-PVP-.git
cd MiloLuna-PVP-
```

### 2. Configure Environment Variables

#### Root `.env`

Create a `.env` file in the project root:

```env
# Service Ports & Client URL
SERVER_PORT=your_server_port
CLIENT_PORT=your_client_port
MODEL_PORT=your_model_port
CLIENT_URL=your_website_url

# Database & Auth
MONGO_URI=your_mongodb_connection_uri
JWT_SECRET=your_jwt_secret

# Email Service
RESEND_API_KEY=your_resend_api_key

# AI & RAG Configuration
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.1-flash-lite-preview
GEMINI_FILE_SEARCH_STORE=your_file_search_store_id
RAG_DOCS_DIR=/app/rag_docs
GOOGLE_SERVICE_KEY_JSON=your_service_account_json
```

#### Client `client/.env`

Create a `.env` file inside the `client/` directory:

```env
VITE_API_URL=http://localhost:3000
```

### 3. Build and Run

Start all services with Docker Compose:

```bash
docker compose up --build
```

Once the containers are running, open the application in your browser at the port configured in `CLIENT_PORT`.

## Disclaimer

AI-generated recommendations are intended for informational purposes only and do not replace professional veterinary advice.
