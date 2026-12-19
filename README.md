# SupportMemory — AI Customer Support Workspace

A full-stack AI customer support platform powered by **Hindsight** persistent memory, real-time speech-to-text & text-to-speech Voice Mode, multimodal file attachments, customer CRM & insights, and live SQLite analytics.

## Features

- **7-Section Workspace**: Dashboard, New Chat, Chat History, Customers (with full per-customer Eye Icon Details view), AI Memory, Analytics, and Settings.
- **Persistent Hindsight Memory**: Recalls customer context before generating replies and retains key facts per customer bank (`customer-<slug>`) synced with Hindsight and SQLite.
- **Working Voice Mode & Voice Over**: Browser speech recognition (microphone capture + permission error handling) and spoken AI replies via Web Speech Synthesis.
- **Multimodal Attachments**: Supports Photos, Videos, Camera capture, Screen capture, PDF, PPT, HTML, CSV, ZIP, and Documents.
- **Standalone Python & Node.js Runtimes**: Runs directly with **Python (`python server.py` on port 8000)** using the pre-built `dist/` frontend (no Node.js required), or separately with **Node.js (`npm run dev` on port 3000)**.

## 1. Run with Python Only (No Node.js Required — Port 8000)

The frontend bundle (`dist/`) is pre-built, so you do **not** need `npm` or Node.js to run the Python app.

Create `.env` from `.env.example` and add your keys (`GEMINI_API_KEY` or `LLM_API_KEY`, plus optional `HINDSIGHT_API_KEY` and `HINDSIGHT_URL=https://api.hindsight.vectorize.io`):

```powershell
copy .env.example .env
```

Install Python dependencies and run tests + server:

```powershell
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python test_core.py
python test_server.py
python server.py
```

Open **http://127.0.0.1:8000** in Google Chrome or Microsoft Edge.

## 2. Run Separately with Node.js (Port 3000)

If you want to run or develop the Node.js / Express + Vite server independently:

```bash
npm install
npm run dev
```

Or build and start in production mode:

```bash
npm install
npm run build
npm start
```

Open **http://localhost:3000**.
