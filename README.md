# 🧠 SupportMemory — AI Customer Support Workspace

A full-stack AI customer support platform powered by **Hindsight** persistent memory. It remembers each customer across conversations, speaks and listens through Voice Mode, accepts multimodal attachments, and tracks everything in a CRM and live analytics dashboard backed by SQLite.

## ✨ Features

- 📊 **Dashboard** – total customers, active customers, support tickets, satisfaction score, recent customers, customer insights, recent activity and quick navigation.
- 💬 **New Chat** – AI support chat with a customer info panel (profile, previous issues, memory timeline, ticket status, quick actions such as *View Memory* and *Create Ticket*).
- 🧠 **Persistent Hindsight memory** – recalls customer context before every reply and retains key facts in a per-customer memory bank (`customer-<slug>`), synced between Hindsight and SQLite.
- 👋 **Returning-customer recognition** – when a customer introduces themselves ("I'm Anurag"), the agent finds past conversations and asks whether to **Link Previous Chat**, **Link Profile Only** or **Keep Fresh Chat**.
- 🎙️ **Voice Mode & Voice Over Reply** – browser speech recognition (microphone input) and spoken AI replies through Web Speech Synthesis.
- 📎 **Multimodal attachments** – photos, videos, camera capture, screen capture, PDF, PPT, HTML, CSV, ZIP and documents.
- 🕘 **Chat History** – browse and reopen past conversations.
- 👥 **Customers** – CRM list with a per-customer details view (eye icon).
- 🗂️ **AI Memory** – memory categories (User Preferences, Past Conversations, Support Resolutions, Knowledge Base, Company Policies) with on/off toggles, stored Hindsight memories, memory usage meter, and a **Test Hindsight Recall** tool to query a customer's memory bank.
- 📈 **Analytics & Settings** – live SQLite analytics and workspace settings.

## 📁 Project structure

| Path | Purpose |
|------|---------|
| `server.py`, `core.py`, `db.py` | Python (FastAPI) backend, support agent and SQLite layer (port **8000**) |
| `dist/` | Pre-built frontend served by the Python server |
| `src/`, `index.html` | React frontend source |
| `test_core.py`, `test_server.py` | Python tests |
| `.env.example` | Template for environment variables |

## 📋 Prerequisites

- **Python 3.10+** (the Python runtime)
- A **Gemini** or **Groq / xAI** API key, and optionally a **Hindsight** API key from https://ui.hindsight.vectorize.io
- Google Chrome or Microsoft Edge (for speech recognition)

Check your Python version:

```powershell
py --version
```

## 🔑 1. Environment setup

Create your `.env` file from the template and fill in your own keys:

```powershell
copy .env.example .env
```

| Variable | Description |
|----------|-------------|
| `GEMINI_API_KEY` | Gemini API key |
| `LLM_API_KEY` | Optional Groq (`gsk_...`) or xAI (`xai-...`) key, used instead of Gemini |
| `LLM_MODEL` | Optional model override |
| `HINDSIGHT_API_KEY` | Hindsight persistent memory key |
| `HINDSIGHT_URL` | `https://api.hindsight.vectorize.io` (or your self-hosted URL, e.g. `http://localhost:8888`) |

> ⚠️ **Never commit real API keys.** `.env` is git-ignored. Keep `.env.example` values empty, and revoke any key that was ever pushed to GitHub.

## 🖥️ 2. Run with Python (port 8000)

### 📦 Create and activate a virtual environment

```powershell
py -m venv .venv
.venv\Scripts\activate
```

If PowerShell blocks activation, run this once in the same window and activate again:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
```

### ⬇️ Install dependencies

```powershell
pip install -r requirements.txt
pip install streamlit groq python-dotenv
pip install hindsight-client
```

Verify the Hindsight client installed:

```powershell
pip show hindsight-client
```

### 🚀 Run tests and start the server

```powershell
python test_core.py
python test_server.py
python server.py
```

🌐 Open **http://127.0.0.1:8000**

> 💡 The Python server serves the pre-built frontend from the `dist/` folder. Make sure `dist/` is included in your copy of the project.

### 🔌 Port 8000 already in use?

Find the process that is using the port, then stop it:

```powershell
netstat -ano | findstr :8000
taskkill /PID <PID> /F
```

Replace `<PID>` with the number in the last column of the `netstat` output, then run `python server.py` again.

## 🛠️ Troubleshooting

| Problem | Fix |
|---------|-----|
| Script activation blocked in PowerShell | `Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned` |
| `Address already in use` on port 8000 | See *Port 8000 already in use?* above. |
| Microphone / Voice Mode not working | Use Chrome or Edge and allow microphone permission for the site. |
| AI replies fail or memory is empty | Check the keys in `.env` and restart the server after editing it. |

