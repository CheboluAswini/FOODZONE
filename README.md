# 🍕 FOODZONE — AI-Powered Full-Stack Food Delivery Platform

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-4.19-000000?logo=express&logoColor=white)
![Python](https://img.shields.io/badge/Python-FastAPI-009688?logo=fastapi&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![Gemini](https://img.shields.io/badge/AI-Gemini%202.5%20Flash-4285F4?logo=google&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

> **FOODZONE** is a production-oriented, 4-service food delivery platform combining **Agentic AI (Gemini Function Calling)**, a **Hybrid ML Recommendation Engine (ALS + TF-IDF)** with a **4-tier fallback strategy**, **Stripe webhook-verified payments**, and **database-isolated admin security**.

---

## ✨ Key Highlights

- **🤖 Agentic AI Chatbot (Gemini 2.5 Flash + Function Calling + SSE)**: Dynamically executes `search_menu`, `get_my_orders`, `get_popular_items`, and `add_to_cart` against MongoDB, with **Server-Sent Events (SSE)** streaming via `POST /api/chat/stream`.
- **🔍 Semantic Menu Search**: Uses Gemini `text-embedding-004` dense vector embeddings + cosine similarity (`GET /api/chat/semantic-search?q=...`) so users can search by craving or mood.
- **🧠 Hybrid ML Recommendation Engine (FastAPI)**: Combines **Alternating Least Squares (ALS, 64 latent factors)** collaborative filtering with **TF-IDF** content-based filtering and a **+0.15 category boost**, backed by a **4-tier graceful degradation pipeline** (`hybrid-model` → `content-popular` → `popular` → `popular-db`) and a **5s latency SLA**.
- **💳 Multi-Gateway Payments & Webhook Security**: Supports **Stripe Checkout** (with `express.raw()` + `stripe.webhooks.constructEvent()` signature verification), **COD**, **UPI**, and **NetBanking**.
- **🔐 Defense-in-Depth Security**: JWT authentication, `bcryptjs` (10 salt rounds), dual-layer admin authorization (`admin_data` isolated database), CORS whitelisting, and in-memory rate limiting.
- **🐳 Containerized & CI/CD Ready**: Docker Compose orchestration (MongoDB, Node.js Backend, Python ML Service) + GitHub Actions matrix testing across Node.js 18.x & 20.x.

---

## 🎬 Live Demo Recording

> *Upload or link your screen recording (`docs/demo.gif` or a GitHub-hosted `.mp4`) below to showcase the end-to-end user, admin, AI chatbot, and Stripe checkout flow.*

![FOODZONE Live Demo](docs/demo.gif)

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    U[User Browser\nReact + Vite :5173] -->|Axios + JWT| B[Node.js / Express API :5000]
    A[Admin Dashboard\nReact + Vite :5176] -->|Axios + Admin JWT| B
    B -->|Mongoose| M1[(MongoDB\nfoodzone)]
    B -->|Isolated DB| M2[(MongoDB\nadmin_data)]
    B -->|Checkout + Webhooks| S[Stripe API]
    B -->|Function Calling| G[Gemini 2.5 Flash]
    B -->|5s Timeout Proxy| ML[FastAPI ML Service :8000\nALS + TF-IDF]
    ML -->|PyMongo| M1
```

---

## 🚀 Quick Start

### 1. Run with Docker Compose
```bash
docker-compose up --build
```

### 2. Run Locally (Development)
```bash
# Backend
cd backend && npm install && npm run dev

# User Frontend
cd frontend && npm install && npm run dev

# Admin Dashboard
cd admin && npm install && npm run dev

# ML Service
cd ml-service && pip install -r requirements.txt && uvicorn main:app --port 8000
```

---

## 📊 ML Evaluation
Offline ranking metrics (`Precision@K`, `Recall@K`, `NDCG@K`) are available in [`ml-service/evaluate.py`](ml-service/evaluate.py):
```bash
python ml-service/evaluate.py
```

---

## 🛠️ Tech Stack
- **Frontend**: React 18, Vite, React Router, Context API, Axios, React Toastify
- **Backend**: Node.js 20, Express.js, Mongoose, JWT, bcryptjs, Stripe, Multer
- **AI / ML**: Google Gemini 2.5 Flash (Function Calling), Python FastAPI, `implicit` (ALS), `scikit-learn` (TF-IDF), `joblib`
- **DevOps**: Docker, Docker Compose, GitHub Actions, MongoDB Atlas
