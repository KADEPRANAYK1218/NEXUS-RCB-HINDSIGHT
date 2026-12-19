"""Full-stack Python FastAPI server for SupportMemory. Run: python server.py -> http://127.0.0.1:8000"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import os
import re
import secrets
import time
import zipfile
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response, StreamingResponse
from pydantic import BaseModel

from core import SupportAgent, llm_settings
from db import DEFAULT_SETTINGS, get_connection, init_database, slugify

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
DIST_DIR = BASE_DIR / "dist"
SERVER_UI_DIR = BASE_DIR / "server" / "ui"


class CustomerBody(BaseModel):
    customer: str = "demo"


def slug(name: str) -> str:
    """Same customer name always gives the same memory bank."""
    return slugify(name)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _format_topic(text: str) -> str:
    lower = text.lower()
    if any(k in lower for k in ("password", "2fa", "otp", "authenticator", "forgot", "reset")):
        return "Password Reset"
    if any(k in lower for k in ("invoice", "billing", "gst", "payment", "charge", "refund", "plan", "seat")):
        return "Billing Support"
    if any(k in lower for k in ("login", "account", "sso", "saml", "vpn", "access", "locked")):
        return "Account Access"
    return "Technical Issue"


def _short_title(message: str) -> str:
    cleaned = re.sub(r"\s+", " ", message).strip()
    if not cleaned:
        return "Support Conversation"
    words = cleaned.split(" ")[:6]
    joined = " ".join(words)
    return f"{joined}..." if len(cleaned) > len(joined) else joined


def _get_settings(conn) -> dict[str, Any]:
    row = conn.execute("SELECT value FROM settings WHERE key = ?", ("workspace",)).fetchone()
    if not row:
        return dict(DEFAULT_SETTINGS)
    try:
        return {**DEFAULT_SETTINGS, **json.loads(row["value"])}
    except Exception:
        return dict(DEFAULT_SETTINGS)


def _extract_attachment_info(filename: str, mime: str, data: bytes) -> tuple[dict[str, Any], str]:
    ext = Path(filename).suffix.lower()
    kind = "document"
    extracted = ""
    preview_url = None

    if mime.startswith("image/"):
        kind = "image"
        if len(data) <= 350 * 1024:
            preview_url = f"data:{mime};base64,{base64.b64encode(data).decode('ascii')}"
        extracted = f"Uploaded image attachment: {filename} ({len(data)//1024} KB)."
    elif mime.startswith("video/"):
        kind = "video"
        extracted = f"Uploaded video attachment: {filename} ({len(data)//1024} KB)."
    elif ext == ".zip" or "zip" in mime:
        kind = "archive"
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                names = zf.namelist()[:25]
                snippets = [f"ZIP archive entries ({len(names)}): {', '.join(names)}"]
                for name in names[:5]:
                    if not name.endswith("/") and Path(name).suffix.lower() in {
                        ".txt", ".md", ".csv", ".json", ".log", ".html", ".py", ".ts", ".js"
                    }:
                        content = zf.read(name).decode("utf-8", errors="ignore")[:800]
                        snippets.append(f"--- {name} ---\n{content}")
                extracted = "\n".join(snippets)
        except Exception:
            extracted = f"Uploaded ZIP archive: {filename}."
    elif mime.startswith("text/") or ext in {".csv", ".html", ".htm", ".json", ".md", ".txt", ".log", ".xml", ".yaml", ".yml"}:
        kind = "csv" if ext == ".csv" else ("html" if ext in {".html", ".htm"} else "document")
        raw = data.decode("utf-8", errors="ignore")
        if ext in {".html", ".htm"}:
            raw = re.sub(r"<script[\s\S]*?</script>", " ", raw, flags=re.I)
            raw = re.sub(r"<style[\s\S]*?</style>", " ", raw, flags=re.I)
            raw = re.sub(r"<[^>]+>", " ", raw)
            raw = re.sub(r"\s+", " ", raw).strip()
        extracted = raw[:4000]
    else:
        kind = "pdf" if ext == ".pdf" else ("ppt" if "ppt" in ext else "document")
        printable = re.sub(r"[^\x20-\x7E\n]", " ", data.decode("latin-1", errors="ignore"))
        printable = re.sub(r"\s+", " ", printable).strip()
        extracted = printable[:3000] if len(printable) > 40 else f"Uploaded {kind.upper()} file: {filename}."

    meta = {"name": filename, "mimeType": mime, "size": len(data), "kind": kind}
    if preview_url:
        meta["previewUrl"] = preview_url
    return meta, extracted


def _create_customer_record(
    conn,
    name: str,
    email: str = "",
    phone: str = "+91 98000 00000",
    location: str = "India",
    plan: str = "Standard",
    status: str = "Active",
    device_info: str = "Web Browser",
    seed_memory: bool = True,
) -> dict[str, Any]:
    clean_name = name.strip()
    base_slug = slugify(clean_name)
    exists = conn.execute("SELECT id FROM customers WHERE slug = ?", (base_slug,)).fetchone()
    unique_slug = f"{base_slug}-{secrets.token_hex(2)}" if exists else base_slug
    cid = f"cust-{secrets.token_hex(4)}"
    code_num = 1300 + secrets.randbelow(8600)
    code = f"#{code_num}"
    colors = ["#6366f1", "#0ea5e9", "#3b82f6", "#10b981", "#8b5cf6", "#f59e0b", "#06b6d4"]
    avatar_color = colors[code_num % len(colors)]
    now = _now_iso()
    clean_email = email.strip() or f"{unique_slug}@customer.supportmemory.local"
    clean_phone = phone.strip() or "+91 98000 00000"
    clean_loc = location.strip() or "Remote"
    clean_plan = plan.strip() or "Standard"
    clean_status = status.strip() or "Active"
    clean_dev = device_info.strip() or "Web Browser"

    conn.execute(
        """INSERT INTO customers (
            id, customer_code, slug, name, email, phone, status, location, plan,
            device_info, joined_at, last_activity_at, satisfaction_rating, avatar_color, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 4.9, ?, ?)""",
        (cid, code, unique_slug, clean_name, clean_email, clean_phone, clean_status, clean_loc, clean_plan, clean_dev, now, now, avatar_color, now),
    )
    conn.execute(
        "INSERT INTO customer_activities (id, customer_id, type, title, detail, created_at) VALUES (?, ?, 'chat', ?, ?, ?)",
        (f"act-{secrets.token_hex(4)}", cid, "Customer profile created", f"Added {clean_name} ({clean_plan} plan).", now),
    )
    if seed_memory:
        conn.execute(
            "INSERT INTO memories (id, customer_id, bank_id, category, content, source, hindsight_synced, created_at) VALUES (?, ?, ?, 'User Preferences', ?, 'manual', 0, ?)",
            (f"mem-{secrets.token_hex(6)}", cid, f"customer-{unique_slug}", f"{clean_name} is on the {clean_plan} plan located in {clean_loc} using {clean_dev}.", now),
        )
    conn.commit()
    return dict(conn.execute("SELECT * FROM customers WHERE id = ?", (cid,)).fetchone())


def _recent_convs_for_customer(conn, customer_id: str, exclude_conv_id: str, limit: int = 4) -> list[dict[str, Any]]:
    rows = conn.execute(
        """SELECT cv.id, cv.title, cv.topic, cv.status, cv.updated_at,
            (SELECT m.content FROM messages m WHERE m.conversation_id = cv.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
            (SELECT m.content FROM messages m WHERE m.conversation_id = cv.id AND m.role = 'user' ORDER BY m.created_at ASC LIMIT 1) AS first_user_message
           FROM conversations cv
           WHERE cv.customer_id = ? AND cv.id != ?
           ORDER BY cv.updated_at DESC
           LIMIT ?""",
        (customer_id, exclude_conv_id, limit),
    ).fetchall()
    return [dict(r) for r in rows]


def _resolve_chat_customer(conn, customer_id_in: str, raw_message: str) -> dict[str, Any]:
    all_custs = [dict(r) for r in conn.execute("SELECT * FROM customers ORDER BY last_activity_at DESC").fetchall()]
    real_custs = [c for c in all_custs if c.get("email") != "guest@supportmemory.local"]
    msg = raw_message.strip()
    msg_lower = msg.lower()

    email_match = re.search(r"\b([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})\b", msg, re.I)
    code_match = re.search(r"(#\d{3,6})\b", msg)
    intro_match = re.search(
        r"\b(?:my name(?:'s| is)|name(?:'s| is)|i\s+am|i'm|im|this is|call me|myself|hello i am|hi i am|hey i'm|hey i am|hey im|hi im)\s+([a-z0-9][a-z0-9\s]{1,32}?)(?=[.,!?\n]|\s+(?:and|or|but|remember|please|pls|plz|save|keep|note|help|need|want|have|has|had|got|was|is|am|are|my|i|you|u|from|with|having|about|here|again|back|on|for|to|in|at)\b|$)",
        msg,
        re.I,
    )
    non_names = {
        "back", "here", "having", "getting", "facing", "using", "trying", "asking",
        "doing", "calling", "writing", "telling", "wondering", "checking", "testing",
        "locked", "seeing", "running", "experiencing", "logged", "okay", "ok", "yes",
        "no", "hi", "hello", "hey", "feeling",
        "remember", "sure", "confused", "stuck", "still", "just", "only", "also",
        "already", "very", "so", "really", "actually",
        "new", "looking", "sorry", "fine", "good", "ready", "unable", "not",
        "anyone", "someone", "other", "else", "customer", "person", "user",
        "same", "name", "named", "called",
        "me", "what", "that", "this", "it", "him", "her", "them", "they", "there",
        "anything", "something", "everything", "my", "our", "your", "about",
        "who", "is", "was", "are",
    }
    extracted_name = None
    if intro_match:
        cand = re.sub(r"\s+", " ", intro_match.group(1)).strip()
        if cand and cand.split(" ")[0].lower() not in non_names:
            extracted_name = cand

    is_lookup_query = bool(
        re.search(
            r"\b(is there any(?:one)?|anyone(?:\s+else)?(?:\s+named|\s+called|\s+with)?|any other(?:\s+one)?|do you have(?:\s+anyone)?|same name|someone named|who\s+is|who\s+was|who's|whos|(?:do|did|d)\s+(?:you|u)\s+(?:remember|know)|can you recall|tell me about|what do you remember about|what do you know about)\b",
            msg,
            re.I,
        )
    )
    lookup_m = re.search(
        r"(?:is there any(?:one)?(?:\s+else)?(?:\s+named|\s+called)?|anyone(?:\s+else)?(?:\s+named|\s+called)|any other(?:\s+one)?(?:\s+named|\s+called)?|do you have(?:\s+anyone)?(?:\s+named|\s+called)?|someone(?:\s+named|\s+called)|who\s+is|who\s+was|who's|whos|(?:do|did|d)\s+(?:you|u)\s+(?:remember|know)(?:\s+who)?|can you recall(?:\s+who)?|tell me about|what do you remember about|what do you know about)\s+([a-z0-9][a-z0-9\s]{1,30}?)(?=[.,!?\n]|\s+(?:and|or|is|was|in|here|already|before|with|same|name|profile|customer|chat|chats|record|records|database|db|from|about|do|did|can)\b|$)",
        msg,
        re.I,
    )
    lookup_name = re.sub(r"\s+", " ", lookup_m.group(1)).strip() if lookup_m else None
    if lookup_name and lookup_name.split(" ")[0].lower() in non_names:
        lookup_name = None

    selected_customer = (
        next((c for c in real_custs if c["id"] == customer_id_in), None)
        if customer_id_in and customer_id_in != "__auto__"
        else None
    )
    lookup_target = (
        lookup_name
        or extracted_name
        or (selected_customer["name"].split(" ")[0] if (is_lookup_query and selected_customer) else None)
    )

    def find_same_name(q: str | None) -> list[dict[str, Any]]:
        if not q:
            return []
        q_lower = q.strip().lower()
        q_first = q_lower.split(" ")[0]
        if len(q_first) < 2:
            return []
        return [
            c
            for c in real_custs
            if c["name"].lower() == q_lower
            or c["name"].lower().split(" ")[0] == q_first
            or (len(q_lower) >= 3 and q_lower in c["name"].lower())
        ]

    matched = None
    same_name_cands: list[dict[str, Any]] = []

    if email_match:
        em = email_match.group(1).lower()
        matched = next((c for c in real_custs if c["email"].lower() == em), None)
    if not matched and code_match:
        cd = code_match.group(1)
        matched = next((c for c in real_custs if c["customer_code"] == cd), None)
    if not matched and len(msg_lower) >= 2:
        full_matches = []
        for c in real_custs:
            cl = c["name"].lower()
            if len(cl) < 2:
                continue
            if len(cl) >= 3 and cl in msg_lower:
                full_matches.append(c)
            elif len(cl) == 2 and re.search(rf"\b{re.escape(cl)}\b", msg_lower):
                full_matches.append(c)
        if full_matches:
            same_name_cands = full_matches
            if not is_lookup_query or extracted_name:
                matched = full_matches[0]

    name_to_check = extracted_name or lookup_target
    if name_to_check:
        name_matches = find_same_name(name_to_check)
        if name_matches:
            seen_ids = {c["id"] for c in same_name_cands}
            for cand in name_matches:
                if cand["id"] not in seen_ids:
                    same_name_cands.append(cand)
                    seen_ids.add(cand["id"])
            if not matched and (not is_lookup_query or extracted_name):
                matched = name_matches[0]

    if matched and len(same_name_cands) <= 1:
        related = find_same_name(matched["name"].split(" ")[0])
        if related:
            same_name_cands = [matched, *[c for c in related if c["id"] != matched["id"]]]

    dev_mention = re.search(r"(?:i am using|i'm using|i use|on my|using)\s+(?:a|an)?\s*([^.,;!\n]{3,45})", msg, re.I)
    detected_device = dev_mention.group(1).strip() if dev_mention else None

    if is_lookup_query and not extracted_name and not email_match and not code_match:
        if selected_customer:
            return {
                "customer": selected_customer,
                "identified": False,
                "auto_created": False,
                "is_lookup": True,
                "same_name": same_name_cands,
            }
        guest = next((c for c in all_custs if c["email"] == "guest@supportmemory.local"), None)
        if guest:
            return {
                "customer": guest,
                "identified": False,
                "auto_created": False,
                "is_lookup": True,
                "same_name": same_name_cands,
            }
        created_guest = _create_customer_record(
            conn, "New Customer", email="guest@supportmemory.local", device_info=detected_device or "Web Browser", seed_memory=False
        )
        return {
            "customer": created_guest,
            "identified": False,
            "auto_created": True,
            "is_lookup": True,
            "same_name": same_name_cands,
        }

    if matched:
        if detected_device and matched.get("device_info") == "Web Browser":
            conn.execute("UPDATE customers SET device_info = ? WHERE id = ?", (detected_device, matched["id"]))
            conn.commit()
            matched["device_info"] = detected_device
        return {
            "customer": matched,
            "identified": matched["id"] != customer_id_in,
            "auto_created": False,
            "is_lookup": is_lookup_query,
            "same_name": same_name_cands or [matched],
        }

    if customer_id_in and customer_id_in != "__auto__" and not extracted_name and not email_match:
        selected = next((c for c in all_custs if c["id"] == customer_id_in), None)
        if selected:
            if detected_device and selected.get("device_info") == "Web Browser":
                conn.execute("UPDATE customers SET device_info = ? WHERE id = ?", (detected_device, selected["id"]))
                conn.commit()
                selected["device_info"] = detected_device
            return {
                "customer": selected,
                "identified": False,
                "auto_created": False,
                "is_lookup": is_lookup_query,
                "same_name": same_name_cands,
            }

    if customer_id_in == "__auto__" or extracted_name or email_match or not all_custs:
        if extracted_name or email_match:
            disp = " ".join(w.capitalize() for w in extracted_name.split(" ")) if extracted_name else email_match.group(1).split("@")[0]
            created = _create_customer_record(
                conn,
                disp,
                email=email_match.group(1) if email_match else "",
                device_info=detected_device or "Web Browser",
                seed_memory=False,
            )
            return {
                "customer": created,
                "identified": True,
                "auto_created": True,
                "is_lookup": is_lookup_query,
                "same_name": [],
            }
        guest = next((c for c in all_custs if c["email"] == "guest@supportmemory.local"), None)
        if guest:
            return {"customer": guest, "identified": False, "auto_created": False, "is_lookup": is_lookup_query, "same_name": []}
        created_guest = _create_customer_record(
            conn, "New Customer", email="guest@supportmemory.local", device_info=detected_device or "Web Browser", seed_memory=False
        )
        return {"customer": created_guest, "identified": False, "auto_created": True, "is_lookup": is_lookup_query, "same_name": []}

    return {"customer": all_custs[0], "identified": False, "auto_created": False, "is_lookup": is_lookup_query, "same_name": []}


def _extract_memory_facts(customer_name: str, user_text: str, reply_text: str) -> list[tuple[str, str]]:
    cleaned = re.sub(r"\s+", " ", user_text).strip()
    cleaned = re.sub(r"\bplease remember (this|that|it)(\s+solution)?(\s+for future support|\s+for next time)?[.!]*", "", cleaned, flags=re.I)
    cleaned = re.sub(r"\bplease help me troubleshoot( this issue)?[.!]*", "", cleaned, flags=re.I).strip()
    if not cleaned:
        return []
    if re.match(r"^(hi|hello|hey|good morning|good afternoon|good evening|thanks|thank you|ok|okay|yes|no)[.!?\s]*$", cleaned, re.I):
        return []

    lower = cleaned.lower()
    if re.match(r"^(who\s+is|who's|whos|do you remember|did you remember|what did i|what was my|what solution worked|can you recall|do you know|tell me about|tell me what you remember|what do you remember|what do you know)", lower) and not re.search(r"(fixed|solved|resolved|using|issue is|problem is)", lower):
        return []
    if re.search(r"\b(is there any|is there anyone|anyone named|anyone called|any other(?:\s+one)?\s+with(?:\s+the)?\s+same\s+name|anyone with(?:\s+the)?\s+same\s+name|same name)\b", lower) and not re.search(r"(fixed|solved|resolved|crashing|error|issue|problem|vpn|billing|password)", lower):
        return []

    subject = customer_name if customer_name and customer_name != "New Customer" else "Customer"
    facts: list[tuple[str, str]] = []

    if re.search(r"(was fixed|fixed after|it worked|worked|fixed it|resolved|issue is gone|solved|problem solved)", lower):
        clean_res = re.sub(r"\bmy\b", "their", cleaned, flags=re.I)
        facts.append((f"{subject}: {clean_res[:200]}", "Support Resolutions"))

    dev_m = re.search(r"(?:i am using|i'm using|i use|using|on my|device is|running|prefer|language is)\s+(?:a|an)?\s*([^.,;!\n]{3,60})", cleaned, re.I)
    if dev_m:
        facts.append((f"{subject} uses {dev_m.group(1).strip()}.", "User Preferences"))

    cat = "Past Conversations"
    combined = f"{cleaned} {reply_text}".lower()
    if any(k in combined for k in ("was fixed", "fixed after", "it worked", "fixed it", "resolved", "solved", "clearing cache", "restarted")):
        cat = "Support Resolutions"
    elif any(k in combined for k in ("prefer", "always use", "windows", "mac", "linux", "chrome", "safari", "firefox")):
        cat = "User Preferences"
    elif any(k in combined for k in ("policy", "refund", "sla", "gst", "billing", "invoice")):
        cat = "Company Policies"

    sentences = [
        s.strip()
        for s in re.split(r"(?<=[.!?])\s+", cleaned)
        if len(s.strip()) > 4
        and not re.match(r"^(hi|hello|hey)[,\s]+(my name is|i am|i'm)", s.strip(), re.I)
        and not re.match(r"^my name is\s+", s.strip(), re.I)
        and not re.match(r"^(i am using|i'm using|i use)\s+", s.strip(), re.I)
    ]
    core_issue = (" ".join(sentences).strip() or cleaned)[:200]
    if cat != "Support Resolutions" or not facts:
        fmt = re.sub(r"\bMy\b", f"{subject}'s", core_issue)
        fmt = re.sub(r"\bmy\b", "their", fmt)
        facts.append((fmt if fmt.startswith(subject) else f"{subject}: {fmt}", cat))

    seen: set[str] = set()
    unique: list[tuple[str, str]] = []
    for content, category in facts:
        key = content.lower()
        if key not in seen:
            seen.add(key)
            unique.append((content, category))
    return unique[:3]


def create_app(agent: SupportAgent | None = None) -> FastAPI:
    init_database()
    holder: dict[str, SupportAgent | None] = {"agent": agent}

    def get_agent() -> SupportAgent | None:
        if holder["agent"] is None:
            try:
                holder["agent"] = SupportAgent()
            except RuntimeError:
                return None
        return holder["agent"]

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        yield
        if holder["agent"] is not None:
            await holder["agent"].aclose()

    app = FastAPI(title="SupportMemory", lifespan=lifespan)

    @app.get("/api/health")
    async def health():
        conn = get_connection()
        try:
            cust_count = conn.execute("SELECT COUNT(*) FROM customers").fetchone()[0]
            mem_count = conn.execute("SELECT COUNT(*) FROM memories").fetchone()[0]
        finally:
            conn.close()

        llm_key = os.getenv("LLM_API_KEY", "").strip()
        gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
        active_key = llm_key or gemini_key
        provider = "Not Configured"
        model = "None"
        if active_key:
            _, default_model = llm_settings(active_key)
            model = os.getenv("LLM_MODEL", "").strip() or default_model
            if active_key.startswith("xai-"):
                provider = "xAI Grok"
            elif active_key.startswith("AIza"):
                provider = "Gemini AI"
            else:
                provider = "Groq"

        return {
            "ok": True,
            "aiOnline": bool(active_key),
            "llm_key": bool(llm_key),
            "hindsight_key": bool(os.getenv("HINDSIGHT_API_KEY", "").strip()),
            "hindsight_url": os.getenv("HINDSIGHT_URL") or "https://api.hindsight.vectorize.io",
            "llm": {"configured": bool(active_key), "provider": provider, "model": model},
            "hindsight": {
                "configured": bool(os.getenv("HINDSIGHT_API_KEY", "").strip()),
                "url": os.getenv("HINDSIGHT_URL") or "https://api.hindsight.vectorize.io",
            },
            "database": {"connected": True, "customers": cust_count, "memories": mem_count},
            "timestamp": _now_iso(),
        }

    @app.post("/api/reset")
    async def reset(body: CustomerBody):
        if holder["agent"] is not None:
            await holder["agent"].flush()
            holder["agent"].reset(slug(body.customer))
        return {"ok": True}

    @app.get("/api/dashboard")
    async def dashboard():
        conn = get_connection()
        try:
            total_customers = conn.execute("SELECT COUNT(*) FROM customers").fetchone()[0]
            active_customers = conn.execute("SELECT COUNT(*) FROM customers WHERE status = 'Active'").fetchone()[0]
            total_tickets = conn.execute("SELECT COUNT(*) FROM tickets").fetchone()[0]
            open_tickets = conn.execute(
                "SELECT COUNT(*) FROM tickets WHERE status IN ('Open', 'In Progress')"
            ).fetchone()[0]
            resolved_tickets = conn.execute(
                "SELECT COUNT(*) FROM tickets WHERE status IN ('Resolved', 'Closed')"
            ).fetchone()[0]
            avg_sat = conn.execute("SELECT AVG(satisfaction_rating) FROM customers").fetchone()[0]
            satisfaction_rate = round((avg_sat / 5) * 100) if avg_sat else 96
            total_chats = conn.execute("SELECT COUNT(*) FROM conversations").fetchone()[0]
            total_memories = conn.execute("SELECT COUNT(*) FROM memories").fetchone()[0]

            recent_customers = [
                dict(r)
                for r in conn.execute(
                    """SELECT c.*,
                        (SELECT COUNT(*) FROM tickets t WHERE t.customer_id = c.id) AS ticket_count,
                        (SELECT COUNT(*) FROM conversations cv WHERE cv.customer_id = c.id) AS chat_count
                       FROM customers c ORDER BY c.last_activity_at DESC LIMIT 6"""
                ).fetchall()
            ]
            cutoff = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
            new_this_month = conn.execute(
                "SELECT COUNT(*) FROM customers WHERE joined_at >= ?", (cutoff,)
            ).fetchone()[0]
            returning = conn.execute(
                """SELECT COUNT(*) FROM customers c
                   WHERE (SELECT COUNT(*) FROM conversations cv WHERE cv.customer_id = c.id) > 1"""
            ).fetchone()[0]
            returning_pct = round((returning / total_customers) * 100) if total_customers else 0

            recent_activity = [
                dict(r)
                for r in conn.execute(
                    """SELECT a.*, c.name AS customer_name, c.customer_code, c.avatar_color
                       FROM customer_activities a
                       JOIN customers c ON c.id = a.customer_id
                       ORDER BY a.created_at DESC LIMIT 6"""
                ).fetchall()
            ]

            return {
                "stats": {
                    "totalCustomers": total_customers,
                    "activeCustomers": active_customers,
                    "totalTickets": total_tickets,
                    "openTickets": open_tickets,
                    "resolvedTickets": resolved_tickets,
                    "satisfactionRate": satisfaction_rate,
                    "totalChats": total_chats,
                    "totalMemories": total_memories,
                },
                "recentCustomers": recent_customers,
                "insights": {
                    "newCustomersThisMonth": new_this_month,
                    "activeCustomers": active_customers,
                    "returningCustomersPct": returning_pct,
                },
                "recentActivity": recent_activity,
            }
        finally:
            conn.close()

    @app.get("/api/customers")
    async def list_customers(search: str = "", status: str = "All"):
        conn = get_connection()
        try:
            sql = """
                SELECT c.*,
                  (SELECT COUNT(*) FROM tickets t WHERE t.customer_id = c.id) AS total_tickets,
                  (SELECT COUNT(*) FROM tickets t WHERE t.customer_id = c.id AND t.status IN ('Resolved', 'Closed')) AS resolved_tickets,
                  (SELECT COUNT(*) FROM conversations cv WHERE cv.customer_id = c.id) AS total_chats
                FROM customers c WHERE 1=1
            """
            params: list[Any] = []
            if search.strip():
                pat = f"%{search.strip().lower()}%"
                sql += " AND (LOWER(c.name) LIKE ? OR LOWER(c.email) LIKE ? OR LOWER(c.customer_code) LIKE ? OR LOWER(c.location) LIKE ?)"
                params.extend([pat, pat, pat, pat])
            if status and status != "All":
                sql += " AND c.status = ?"
                params.append(status)
            sql += " ORDER BY c.last_activity_at DESC"

            customers = [dict(r) for r in conn.execute(sql, params).fetchall()]
            total_customers = conn.execute("SELECT COUNT(*) FROM customers").fetchone()[0]
            active_customers = conn.execute("SELECT COUNT(*) FROM customers WHERE status = 'Active'").fetchone()[0]
            total_tickets = conn.execute("SELECT COUNT(*) FROM tickets").fetchone()[0]
            avg_sat = conn.execute("SELECT AVG(satisfaction_rating) FROM customers").fetchone()[0]
            satisfaction_rate = round((avg_sat / 5) * 100) if avg_sat else 96
            cutoff = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
            new_this_month = conn.execute("SELECT COUNT(*) FROM customers WHERE joined_at >= ?", (cutoff,)).fetchone()[0]
            returning = conn.execute(
                "SELECT COUNT(*) FROM customers c WHERE (SELECT COUNT(*) FROM conversations cv WHERE cv.customer_id = c.id) > 1"
            ).fetchone()[0]

            return {
                "customers": customers,
                "stats": {
                    "totalCustomers": total_customers,
                    "activeCustomers": active_customers,
                    "totalTickets": total_tickets,
                    "satisfactionRate": satisfaction_rate,
                },
                "insights": {
                    "newCustomersThisMonth": new_this_month,
                    "activeCustomers": active_customers,
                    "returningCustomersPct": round((returning / total_customers) * 100) if total_customers else 0,
                },
            }
        finally:
            conn.close()

    @app.post("/api/customers", status_code=201)
    async def create_customer(request: Request):
        body = await request.json()
        name = str(body.get("name", "")).strip()
        if not name:
            raise HTTPException(400, "Customer name is required.")

        conn = get_connection()
        try:
            row = _create_customer_record(
                conn,
                name=name,
                email=str(body.get("email", "")),
                phone=str(body.get("phone", "+91 98000 00000")),
                location=str(body.get("location", "India")),
                plan=str(body.get("plan", "Standard")),
                status=str(body.get("status", "Active")),
                device_info=str(body.get("device_info", "Web Browser")),
                seed_memory=True,
            )
            return {"customer": row}
        finally:
            conn.close()

    @app.get("/api/customers/{customer_id}")
    async def get_customer_detail(customer_id: str, time_range: str = Query("30d", alias="range")):
        conn = get_connection()
        try:
            row = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
            if not row:
                raise HTTPException(404, "Customer not found.")
            customer = dict(row)

            tickets = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM tickets WHERE customer_id = ? ORDER BY created_at DESC", (customer_id,)
                ).fetchall()
            ]
            convs = [
                dict(r)
                for r in conn.execute(
                    """SELECT cv.*,
                        (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = cv.id) AS message_count,
                        (SELECT m.content FROM messages m WHERE m.conversation_id = cv.id ORDER BY m.created_at DESC LIMIT 1) AS last_message
                       FROM conversations cv WHERE cv.customer_id = ? ORDER BY cv.updated_at DESC""",
                    (customer_id,),
                ).fetchall()
            ]
            memories = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM memories WHERE customer_id = ? ORDER BY created_at DESC", (customer_id,)
                ).fetchall()
            ]
            activities = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM customer_activities WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20",
                    (customer_id,),
                ).fetchall()
            ]

            total_tickets = len(tickets)
            resolved_tickets = sum(1 for t in tickets if t["status"] in ("Resolved", "Closed"))
            open_tickets = sum(1 for t in tickets if t["status"] in ("Open", "In Progress"))
            total_chats = len(convs)
            resolved_chats = sum(1 for c in convs if c["status"] in ("Resolved", "Closed"))
            avg_ms = (
                round(sum(c.get("avg_response_ms") or 1200 for c in convs) / len(convs))
                if convs
                else 1200
            )

            topic_counts: dict[str, int] = {}
            for t in tickets:
                topic_counts[t["topic"]] = topic_counts.get(t["topic"], 0) + 1
            for c in convs:
                topic_counts[c["topic"]] = topic_counts.get(c["topic"], 0) + 1
            if not topic_counts:
                topic_counts["General Support"] = 1
            topic_total = sum(topic_counts.values())
            colors = ["#2563eb", "#10b981", "#8b5cf6", "#f59e0b"]
            top_topics = [
                {
                    "name": k,
                    "count": v,
                    "percentage": round((v / topic_total) * 100),
                    "color": colors[i % len(colors)],
                }
                for i, (k, v) in enumerate(sorted(topic_counts.items(), key=lambda x: -x[1])[:4])
            ]

            days = 7 if time_range == "7d" else 10
            series = []
            for i in range(days - 1, -1, -1):
                day = datetime.now(timezone.utc) - timedelta(days=i)
                key = day.strftime("%Y-%m-%d")
                label = day.strftime("%b %d").replace(" 0", " ")
                day_chats = sum(1 for c in convs if c["created_at"][:10] == key)
                day_tickets = sum(1 for t in tickets if t["created_at"][:10] == key)
                series.append({"label": label, "chats": day_chats, "tickets": day_tickets})

            sat = float(customer.get("satisfaction_rating") or 4.8)
            top_name = top_topics[0]["name"]
            ai_insights = [
                (
                    f"{customer['name']} has {len(memories)} stored memory item(s) — \"{memories[0]['content'][:110]}\""
                    if memories
                    else f"{customer['name']} frequently asks about {top_name}."
                ),
                (
                    f"Currently has {open_tickets} open ticket(s) requiring follow-up ({resolved_tickets} resolved)."
                    if open_tickets > 0
                    else f"All {total_tickets} support ticket(s) for this customer are resolved."
                ),
                f"Customer satisfaction is consistently strong ({sat:.1f}/5) on the {customer['plan']} plan.",
            ]
            suggested_actions = [
                {"id": "share-guide", "label": f"Share {top_name} Guide", "prompt": f"Prepare a quick {top_name} checklist for {customer['name']}."},
                {"id": "check-status", "label": f"Review {open_tickets} Open Ticket(s)" if open_tickets else "Check Account Status", "prompt": f"Summarize {customer['name']}'s account status and tickets."},
                {"id": "followup", "label": f"Send {customer['plan']} Follow-up", "prompt": f"Draft a friendly {customer['plan']} check-in for {customer['name']}."},
            ]

            return {
                "customer": customer,
                "stats": {
                    "totalTickets": total_tickets,
                    "resolvedTickets": resolved_tickets,
                    "openTickets": open_tickets,
                    "totalChats": total_chats,
                    "resolvedChats": resolved_chats,
                    "avgResponseSeconds": round(avg_ms / 1000, 1),
                    "satisfactionRating": sat,
                    "satisfactionPct": round((sat / 5) * 100),
                },
                "topTopics": top_topics,
                "activitySeries": series,
                "recentActivity": activities,
                "conversations": convs,
                "tickets": tickets,
                "memories": memories,
                "aiInsights": ai_insights,
                "suggestedActions": suggested_actions,
            }
        finally:
            conn.close()

    @app.patch("/api/customers/{customer_id}")
    async def update_customer(customer_id: str, request: Request):
        body = await request.json()
        conn = get_connection()
        try:
            row = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
            if not row:
                raise HTTPException(404, "Customer not found.")
            ex = dict(row)
            conn.execute(
                """UPDATE customers SET name = ?, email = ?, phone = ?, location = ?, plan = ?, status = ?, device_info = ?
                   WHERE id = ?""",
                (
                    str(body.get("name", ex["name"])).strip(),
                    str(body.get("email", ex["email"])).strip(),
                    str(body.get("phone", ex["phone"])).strip(),
                    str(body.get("location", ex["location"])).strip(),
                    str(body.get("plan", ex["plan"])).strip(),
                    str(body.get("status", ex["status"])).strip(),
                    str(body.get("device_info", ex["device_info"])).strip(),
                    customer_id,
                ),
            )
            conn.commit()
            return {"customer": dict(conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone())}
        finally:
            conn.close()

    @app.delete("/api/customers/{customer_id}")
    async def delete_customer(customer_id: str):
        conn = get_connection()
        try:
            cur = conn.execute("DELETE FROM customers WHERE id = ?", (customer_id,))
            conn.commit()
            if cur.rowcount == 0:
                raise HTTPException(404, "Customer not found.")
            return {"ok": True}
        finally:
            conn.close()

    @app.post("/api/customers/{customer_id}/activity", status_code=201)
    async def add_customer_activity(customer_id: str, request: Request):
        body = await request.json()
        conn = get_connection()
        try:
            if not conn.execute("SELECT id FROM customers WHERE id = ?", (customer_id,)).fetchone():
                raise HTTPException(404, "Customer not found.")
            now = _now_iso()
            aid = f"act-{secrets.token_hex(4)}"
            conn.execute(
                "INSERT INTO customer_activities (id, customer_id, type, title, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (aid, customer_id, str(body.get("type", "email")), str(body.get("title", "Contacted customer")), str(body.get("detail", "")), now),
            )
            conn.execute("UPDATE customers SET last_activity_at = ? WHERE id = ?", (now, customer_id))
            conn.commit()
            return {"id": aid, "ok": True}
        finally:
            conn.close()

    @app.get("/api/conversations")
    async def list_conversations(
        search: str = "",
        status: str = "All",
        time_range: str = Query("all", alias="range"),
        customerId: str = "",
    ):
        conn = get_connection()
        try:
            sql = """
                SELECT cv.*, c.name AS customer_name, c.customer_code, c.email AS customer_email, c.avatar_color,
                  (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = cv.id) AS total_messages,
                  (SELECT m.content FROM messages m WHERE m.conversation_id = cv.id AND m.role = 'user' ORDER BY m.created_at ASC LIMIT 1) AS first_user_message,
                  (SELECT m.content FROM messages m WHERE m.conversation_id = cv.id AND m.role = 'assistant' ORDER BY m.created_at DESC LIMIT 1) AS last_assistant_message
                FROM conversations cv
                JOIN customers c ON c.id = cv.customer_id
                WHERE 1=1
            """
            params: list[Any] = []
            if customerId.strip():
                sql += " AND cv.customer_id = ?"
                params.append(customerId.strip())
            if status and status != "All":
                sql += " AND cv.status = ?"
                params.append(status)
            if time_range == "today":
                start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
                sql += " AND cv.updated_at >= ?"
                params.append(start)
            elif time_range == "7d":
                sql += " AND cv.updated_at >= ?"
                params.append((datetime.now(timezone.utc) - timedelta(days=7)).isoformat())
            elif time_range == "30d":
                sql += " AND cv.updated_at >= ?"
                params.append((datetime.now(timezone.utc) - timedelta(days=30)).isoformat())
            if search.strip():
                pat = f"%{search.strip().lower()}%"
                sql += " AND (LOWER(cv.title) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(cv.topic) LIKE ? OR EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = cv.id AND LOWER(m.content) LIKE ?))"
                params.extend([pat, pat, pat, pat])
            sql += " ORDER BY cv.updated_at DESC"
            return {"conversations": [dict(r) for r in conn.execute(sql, params).fetchall()]}
        finally:
            conn.close()

    @app.get("/api/conversations/{conv_id}")
    async def get_conversation(conv_id: str):
        conn = get_connection()
        try:
            row = conn.execute(
                """SELECT cv.*, c.name AS customer_name, c.customer_code, c.email AS customer_email,
                          c.phone AS customer_phone, c.status AS customer_status, c.device_info, c.plan, c.slug AS customer_slug, c.avatar_color
                   FROM conversations cv JOIN customers c ON c.id = cv.customer_id WHERE cv.id = ?""",
                (conv_id,),
            ).fetchone()
            if not row:
                raise HTTPException(404, "Conversation not found.")
            msgs = []
            for m in conn.execute("SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC", (conv_id,)).fetchall():
                d = dict(m)
                d["memories"] = json.loads(d.get("memories_json") or "[]")
                d["attachments"] = json.loads(d.get("attachments_json") or "[]")
                msgs.append(d)
            ticket = conn.execute("SELECT * FROM tickets WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 1", (conv_id,)).fetchone()
            return {"conversation": dict(row), "messages": msgs, "ticket": dict(ticket) if ticket else None}
        finally:
            conn.close()

    @app.patch("/api/conversations/{conv_id}")
    async def update_conversation(conv_id: str, request: Request):
        body = await request.json()
        conn = get_connection()
        try:
            row = conn.execute("SELECT * FROM conversations WHERE id = ?", (conv_id,)).fetchone()
            if not row:
                raise HTTPException(404, "Conversation not found.")
            ex = dict(row)
            next_status = str(body.get("status", ex["status"]))
            next_title = str(body.get("title", ex["title"]))
            now = _now_iso()
            conn.execute("UPDATE conversations SET status = ?, title = ?, updated_at = ? WHERE id = ?", (next_status, next_title, now, conv_id))
            linked = conn.execute("SELECT id FROM tickets WHERE conversation_id = ? LIMIT 1", (conv_id,)).fetchone()
            if linked:
                resolved_at = now if next_status in ("Resolved", "Closed") else None
                conn.execute("UPDATE tickets SET status = ?, updated_at = ?, resolved_at = ? WHERE id = ?", (next_status, now, resolved_at, linked["id"]))
            conn.commit()
            return {"ok": True, "status": next_status}
        finally:
            conn.close()

    @app.post("/api/conversations/{conv_id}/continue/{target_id}")
    async def continue_conversation(conv_id: str, target_id: str):
        conn = get_connection()
        try:
            target = conn.execute("SELECT * FROM conversations WHERE id = ?", (target_id,)).fetchone()
            if not target:
                raise HTTPException(404, "Previous conversation not found.")
            if conv_id != target_id:
                src = conn.execute("SELECT id FROM conversations WHERE id = ?", (conv_id,)).fetchone()
                if src:
                    conn.execute("UPDATE messages SET conversation_id = ? WHERE conversation_id = ?", (target_id, conv_id))
                    conn.execute("DELETE FROM conversations WHERE id = ?", (conv_id,))
                conn.execute("UPDATE conversations SET status = 'In Progress', updated_at = ? WHERE id = ?", (_now_iso(), target_id))
                conn.commit()
            msgs = []
            for m in conn.execute("SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC", (target_id,)).fetchall():
                d = dict(m)
                d["memories"] = json.loads(d.get("memories_json") or "[]")
                d["attachments"] = json.loads(d.get("attachments_json") or "[]")
                msgs.append(d)
            updated_conv = dict(
                conn.execute(
                    """SELECT cv.*, c.name AS customer_name, c.customer_code, c.email AS customer_email,
                              c.phone AS customer_phone, c.status AS customer_status, c.device_info, c.plan, c.slug AS customer_slug, c.avatar_color
                       FROM conversations cv JOIN customers c ON c.id = cv.customer_id WHERE cv.id = ?""",
                    (target_id,),
                ).fetchone()
            )
            cust_row = conn.execute("SELECT * FROM customers WHERE id = ?", (updated_conv["customer_id"],)).fetchone()
            return {"conversation": updated_conv, "customer": dict(cust_row) if cust_row else None, "messages": msgs}
        finally:
            conn.close()

    @app.post("/api/conversations/{conv_id}/use-match/{customer_id}")
    async def use_match_customer(conv_id: str, customer_id: str):
        conn = get_connection()
        try:
            if not conn.execute("SELECT id FROM conversations WHERE id = ?", (conv_id,)).fetchone():
                raise HTTPException(404, "Conversation not found.")
            cust = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
            if not cust:
                raise HTTPException(404, "Customer not found.")
            conn.execute("UPDATE conversations SET customer_id = ?, updated_at = ? WHERE id = ?", (customer_id, _now_iso(), conv_id))
            conn.commit()
            updated_conv = dict(
                conn.execute(
                    "SELECT cv.*, c.name AS customer_name, c.customer_code FROM conversations cv JOIN customers c ON c.id = cv.customer_id WHERE cv.id = ?",
                    (conv_id,),
                ).fetchone()
            )
            return {"conversation": updated_conv, "customer": dict(cust)}
        finally:
            conn.close()

    @app.post("/api/conversations/{conv_id}/ignore-match")
    async def ignore_match(conv_id: str, request: Request):
        body = await request.json() if request.headers.get("content-type", "").startswith("application/json") else {}
        conn = get_connection()
        try:
            conv = conn.execute("SELECT id, customer_id FROM conversations WHERE id = ?", (conv_id,)).fetchone()
            if not conv:
                raise HTTPException(404, "Conversation not found.")
            curr_cust = conn.execute("SELECT * FROM customers WHERE id = ?", (conv["customer_id"],)).fetchone()
            req_name = str(body.get("name", "")).strip()
            device = str(body.get("device", "")).strip() or "Web Browser"
            new_name = req_name or (
                curr_cust["name"].split(" ")[0]
                if curr_cust and curr_cust["email"] != "guest@supportmemory.local"
                else "New Customer"
            )
            new_cust = _create_customer_record(conn, new_name, device_info=device, seed_memory=False)
            conn.execute("UPDATE conversations SET customer_id = ?, updated_at = ? WHERE id = ?", (new_cust["id"], _now_iso(), conv_id))
            conn.commit()
            updated_conv = dict(
                conn.execute(
                    "SELECT cv.*, c.name AS customer_name, c.customer_code FROM conversations cv JOIN customers c ON c.id = cv.customer_id WHERE cv.id = ?",
                    (conv_id,),
                ).fetchone()
            )
            return {"customer": new_cust, "conversation": updated_conv}
        finally:
            conn.close()

    async def _parse_chat_request(request: Request):
        ctype = request.headers.get("content-type", "")
        files: list[UploadFile] = []
        if "multipart/form-data" in ctype:
            form = await request.form()
            customer_id_in = str(form.get("customerId", "")).strip()
            customer_name_legacy = str(form.get("customer", "")).strip()
            conv_id_in = str(form.get("conversationId", "")).strip()
            raw_message = str(form.get("message", "")).strip()
            use_memory = str(form.get("useMemory", form.get("use_memory", "true"))).lower() != "false"
            for val in form.getlist("files"):
                if hasattr(val, "read"):
                    files.append(val)  # type: ignore[arg-type]
        else:
            body = await request.json()
            customer_id_in = str(body.get("customerId", "")).strip()
            customer_name_legacy = str(body.get("customer", "")).strip()
            conv_id_in = str(body.get("conversationId", "")).strip()
            raw_message = str(body.get("message", "")).strip()
            use_memory = bool(body.get("useMemory", body.get("use_memory", True)))
        return customer_id_in, customer_name_legacy, conv_id_in, raw_message, use_memory, files

    async def _prepare_turn(customer_id_in: str, conv_id_in: str, raw_message: str, use_memory: bool, files: list[UploadFile]):
        conn = get_connection()
        try:
            res_cust = _resolve_chat_customer(conn, customer_id_in, raw_message)
            customer = res_cust["customer"]
            identified_from_msg = res_cust["identified"]
            auto_created = res_cust["auto_created"]
            is_lookup_query = res_cust["is_lookup"]
            same_name_cands = res_cust["same_name"]
            settings = _get_settings(conn)

            stored_attachments = []
            extracted_texts = []
            for f in files[:5]:
                data = await f.read()
                meta, extracted = _extract_attachment_info(f.filename or "file", f.content_type or "application/octet-stream", data)
                stored_attachments.append(meta)
                if extracted:
                    extracted_texts.append(f"Attached file {meta['name']}:\n{extracted}")

            user_text = raw_message or f"Uploaded {', '.join(a['name'] for a in stored_attachments)}"
            llm_prompt = f"{user_text}\n\n[Attachments]\n" + "\n\n".join(extracted_texts) if extracted_texts else user_text
            now = _now_iso()
            conv_id = conv_id_in
            is_new = False

            if conv_id and identified_from_msg and not is_lookup_query:
                conn.execute("UPDATE conversations SET customer_id = ? WHERE id = ?", (customer["id"], conv_id))

            if not conv_id:
                is_new = True
                conv_id = f"conv-{secrets.token_hex(4)}"
                title = _short_title(user_text)
                topic = _format_topic(user_text)
                conn.execute(
                    "INSERT INTO conversations (id, customer_id, title, topic, status, memory_used, avg_response_ms, created_at, updated_at) VALUES (?, ?, ?, ?, 'In Progress', ?, 0, ?, ?)",
                    (conv_id, customer["id"], title, topic, 1 if use_memory else 0, now, now),
                )
                conn.execute(
                    "INSERT INTO customer_activities (id, customer_id, type, title, detail, created_at) VALUES (?, ?, 'chat', ?, ?, ?)",
                    (f"act-{secrets.token_hex(4)}", customer["id"], f"New chat: {title}", user_text[:120], now),
                )

            user_msg_id = f"msg-{secrets.token_hex(5)}"
            conn.execute(
                "INSERT INTO messages (id, conversation_id, role, content, memories_json, attachments_json, response_time_ms, created_at) VALUES (?, ?, 'user', ?, '[]', ?, 0, ?)",
                (user_msg_id, conv_id, user_text, json.dumps(stored_attachments), now),
            )

            prev_msgs = [
                {"role": r["role"], "content": r["content"]}
                for r in conn.execute(
                    "SELECT role, content FROM messages WHERE conversation_id = ? AND id != ? ORDER BY created_at ASC",
                    (conv_id, user_msg_id),
                ).fetchall()
            ]

            is_guest = customer.get("email") == "guest@supportmemory.local"
            primary_cust = customer if not is_guest else (same_name_cands[0] if same_name_cands else None)
            mem_target = customer if not is_guest else primary_cust
            enabled_cats = {r["name"] for r in conn.execute("SELECT name FROM memory_categories WHERE enabled = 1").fetchall()}
            local_mems = []
            if use_memory and mem_target and enabled_cats:
                rows = conn.execute(
                    "SELECT id, customer_id, content, category, source, created_at FROM memories WHERE customer_id = ? OR (customer_id IS NULL AND category IN ('Knowledge Base', 'Company Policies')) ORDER BY created_at DESC LIMIT 40",
                    (mem_target["id"],),
                ).fetchall()
                query_text = f"{mem_target['name']} {user_text}" if is_guest else user_text
                terms = [w for w in re.split(r"[^a-z0-9]+", query_text.lower()) if len(w) > 2]
                scored = []
                for r in rows:
                    if r["category"] not in enabled_cats:
                        continue
                    hits = sum(1 for t in terms if t in r["content"].lower())
                    if r["customer_id"] is None and hits == 0:
                        continue
                    score = (0 if r["customer_id"] is None else 4) + hits * 5
                    scored.append((score, dict(r)))
                scored.sort(key=lambda x: -x[0])
                local_mems = [item for _, item in scored[:6]]

            recent_convs = _recent_convs_for_customer(conn, primary_cust["id"], conv_id, 4) if primary_cust else []
            prev_conv = recent_convs[0] if recent_convs else None
            same_name_matches = [
                {
                    "id": c["id"],
                    "name": c["name"],
                    "customer_code": c["customer_code"],
                    "email": c["email"],
                    "device_info": c["device_info"],
                    "last_activity_at": c.get("last_activity_at") or now,
                    "recentConversations": _recent_convs_for_customer(conn, c["id"], conv_id, 3),
                }
                for c in same_name_cands
            ]

            has_matched_hist = bool(primary_cust and (prev_conv is not None or local_mems or same_name_matches))
            should_offer = bool(
                has_matched_hist
                and (
                    (not auto_created and not is_guest and (is_new or identified_from_msg))
                    or (is_lookup_query and len(same_name_matches) > 0)
                )
            )

            returning_offer = None
            returning_sys = ""
            if should_offer and primary_cust:
                db_mem_cnt = conn.execute(
                    "SELECT COUNT(*) FROM memories WHERE customer_id = ?", (primary_cust["id"],)
                ).fetchone()[0]
                mem_cnt = max(len(local_mems), db_mem_cnt)
                returning_offer = {
                    "customerId": primary_cust["id"],
                    "customerName": primary_cust["name"],
                    "identifiedFromMessage": identified_from_msg,
                    "isLookupQuery": is_lookup_query,
                    "hasSameNameMatches": len(same_name_matches) > 0,
                    "memoryCount": mem_cnt,
                    "lastConversation": prev_conv,
                    "recentConversations": recent_convs,
                    "sameNameMatches": same_name_matches,
                }
                match_summary = " | ".join(
                    f"{m['name']} ({m['customer_code']}, recent chats: {', '.join(rc['title'] for rc in m['recentConversations'])})"
                    for m in same_name_matches
                )
                first_msg_snippet = (prev_conv.get("first_user_message") or "")[:180] if prev_conv else ""
                last_msg_snippet = (prev_conv.get("last_message") or "")[:180] if prev_conv else ""
                instruction_line = (
                    f"Confirm clearly that you remember {primary_cust['name']}, summarize what you remember from the Retrieved Memories and Previous Conversation details above, and explicitly ask: \"Should I link that previous chat to this one, or keep this chat fresh?\""
                    if is_lookup_query
                    else "Clearly tell the user about the matching profile/recent chats found above and ask whether they would like to link that previous chat to this one or keep this chat fresh."
                )
                returning_sys = (
                    f"\nReturning Customer / Name Lookup Context: Recognized {primary_cust['name']} ({primary_cust['customer_code']}, Plan: {primary_cust.get('plan', 'Standard')}, Device: {primary_cust.get('device_info', 'Web Browser')}). "
                    + (f"Matching Profiles: {match_summary}. " if match_summary else "")
                    + (f"Previous Conversation: \"{prev_conv['title']}\" ({prev_conv['status']}). " if prev_conv else "")
                    + (f"Customer Said Earlier: \"{first_msg_snippet}\". " if first_msg_snippet else "")
                    + (f"Previous Assistant Reply: \"{last_msg_snippet}\". " if last_msg_snippet else "")
                    + instruction_line
                )
            elif is_lookup_query:
                returning_sys = "\nName Lookup Context: No existing profile with that name was found in the database. Inform the user politely and help them in a fresh chat."

            conn.commit()
            conv_row = dict(
                conn.execute(
                    "SELECT cv.*, c.name AS customer_name, c.customer_code FROM conversations cv JOIN customers c ON c.id = cv.customer_id WHERE cv.id = ?",
                    (conv_id,),
                ).fetchone()
            )
            return {
                "customer": customer,
                "identified": (identified_from_msg or auto_created) and not is_guest,
                "settings": settings,
                "stored_attachments": stored_attachments,
                "user_text": user_text,
                "llm_prompt": llm_prompt,
                "now": now,
                "conv_id": conv_id,
                "conv_row": conv_row,
                "is_new": is_new,
                "user_msg_id": user_msg_id,
                "prev_msgs": prev_msgs,
                "local_mems": local_mems,
                "returning_offer": returning_offer,
                "returning_sys": returning_sys,
                "use_memory": use_memory,
            }
        finally:
            conn.close()

    def _finalize_turn(prep: dict[str, Any], reply_text: str, recalled_objs: list[dict[str, Any]], elapsed_ms: int):
        assistant_iso = _now_iso()
        assistant_msg_id = f"msg-{secrets.token_hex(5)}"
        conn = get_connection()
        try:
            conn.execute(
                "INSERT INTO messages (id, conversation_id, role, content, memories_json, attachments_json, response_time_ms, created_at) VALUES (?, ?, 'assistant', ?, ?, '[]', ?, ?)",
                (assistant_msg_id, prep["conv_id"], reply_text, json.dumps(recalled_objs), elapsed_ms, assistant_iso),
            )
            conn.execute(
                "UPDATE conversations SET updated_at = ?, memory_used = ?, avg_response_ms = ? WHERE id = ?",
                (assistant_iso, 1 if recalled_objs or prep["use_memory"] else 0, elapsed_ms, prep["conv_id"]),
            )
            conn.execute("UPDATE customers SET last_activity_at = ? WHERE id = ?", (assistant_iso, prep["customer"]["id"]))

            memory_saved = False
            is_guest = prep["customer"].get("email") == "guest@supportmemory.local"
            if prep["use_memory"] and not is_guest and prep["settings"].get("autoSaveChatHistory", True):
                facts = _extract_memory_facts(prep["customer"]["name"], prep["user_text"], reply_text)
                if not facts and prep.get("identified") and not prep["returning_offer"]:
                    facts = [(f"{prep['customer']['name']} introduced themselves ({prep['user_text'][:120]}).", "Past Conversations")]
                bank_id = f"customer-{prep['customer']['slug']}"
                for content, cat in facts:
                    conn.execute(
                        "INSERT INTO memories (id, customer_id, bank_id, category, content, source, hindsight_synced, created_at) VALUES (?, ?, ?, ?, ?, 'chat', 0, ?)",
                        (f"mem-{secrets.token_hex(6)}", prep["customer"]["id"], bank_id, cat, content, assistant_iso),
                    )
                    memory_saved = True
            conn.commit()
            return assistant_msg_id, assistant_iso, memory_saved
        finally:
            conn.close()

    @app.post("/api/chat/stream")
    async def chat_stream_endpoint(request: Request):
        customer_id_in, _legacy, conv_id_in, raw_message, use_memory, files = await _parse_chat_request(request)
        if not raw_message and not files:
            raise HTTPException(400, "Message is empty.")

        prep = await _prepare_turn(customer_id_in, conv_id_in, raw_message, use_memory, files)
        active_agent = get_agent()
        customer = prep["customer"]

        async def event_gen():
            t0 = time.monotonic()
            recalled_objs = list(prep["local_mems"])
            yield json.dumps({
                "type": "meta",
                "conversation": prep["conv_row"],
                "isNewConversation": prep["is_new"],
                "identifiedCustomer": customer if prep["identified"] else None,
                "returningOffer": prep["returning_offer"],
                "userMessage": {
                    "id": prep["user_msg_id"],
                    "conversation_id": prep["conv_id"],
                    "role": "user",
                    "content": prep["user_text"],
                    "memories": [],
                    "attachments": prep["stored_attachments"],
                    "created_at": prep["now"],
                },
                "memories": recalled_objs,
                "hindsightStatus": "local_fallback",
            }) + "\n"

            reply_text = ""
            if active_agent is not None:
                try:
                    sys_ctx = f"Customer: {customer['name']} ({customer['plan']}, {customer['device_info']}), Language: {prep['settings'].get('language', 'English')}{prep['returning_sys']}"
                    async for ev in active_agent.stream_respond(
                        customer["slug"],
                        prep["llm_prompt"],
                        use_memory=use_memory,
                        extra_memories=[m["content"] for m in prep["local_mems"]],
                        system_context=sys_ctx,
                        history=prep["prev_msgs"],
                        persist_memory=customer.get("email") != "guest@supportmemory.local",
                    ):
                        if ev["type"] == "delta":
                            yield json.dumps({"type": "delta", "text": ev["text"]}) + "\n"
                        elif ev["type"] == "done":
                            reply_text = ev["reply"]
                            seen_txt = {m["content"].lower() for m in recalled_objs}
                            for mtxt in ev.get("memories", []):
                                if mtxt.lower() not in seen_txt:
                                    recalled_objs.append({"id": f"hs-{secrets.token_hex(4)}", "content": mtxt, "category": "Past Conversations", "origin": "hindsight", "created_at": prep["now"]})
                except Exception as e:
                    yield json.dumps({"type": "error", "error": str(e)}) + "\n"
                    return
            else:
                ro = prep["returning_offer"]
                if ro:
                    mem_summary = f" Remembering [1]: {recalled_objs[0]['content']}" if recalled_objs else ""
                    prev_summary = (
                        f" from your previous chat \"{ro['lastConversation']['title']}\""
                        if ro.get("lastConversation")
                        else ""
                    )
                    reply_text = f"Yes, I remember {ro['customerName']}{prev_summary}!{mem_summary} Should I link that previous chat to this one, or keep this chat fresh?"
                elif recalled_objs:
                    reply_text = f"Based on your stored memory [1] ({recalled_objs[0]['content']}), let's continue from there."
                elif re.match(r"^(hi|hello|hey|good morning|good afternoon|good evening)[.!?\s]*$", prep["user_text"].strip(), re.I):
                    reply_text = "Hello! How can I help you today?"
                else:
                    reply_text = f"I've noted your request about \"{prep['user_text'][:90]}\". Could you share a few more details so I can help resolve this right away?"
                yield json.dumps({"type": "delta", "text": reply_text}) + "\n"

            elapsed_ms = int((time.monotonic() - t0) * 1000)
            assistant_msg_id, assistant_iso, memory_saved = _finalize_turn(prep, reply_text, recalled_objs, elapsed_ms)
            yield json.dumps({
                "type": "done",
                "assistantMessage": {
                    "id": assistant_msg_id,
                    "conversation_id": prep["conv_id"],
                    "role": "assistant",
                    "content": reply_text,
                    "memories": recalled_objs,
                    "attachments": [],
                    "response_time_ms": elapsed_ms,
                    "created_at": assistant_iso,
                },
                "returningOffer": prep["returning_offer"],
                "memorySaved": memory_saved,
                "responseTimeMs": elapsed_ms,
            }) + "\n"

        return StreamingResponse(event_gen(), media_type="application/x-ndjson")

    @app.post("/api/chat")
    async def chat_endpoint(request: Request):
        customer_id_in, customer_name_legacy, conv_id_in, raw_message, use_memory, files = await _parse_chat_request(request)
        if not raw_message and not files:
            raise HTTPException(400, "Message is empty.")

        active_agent = get_agent()
        if customer_name_legacy and not customer_id_in:
            if active_agent is None:
                raise HTTPException(500, "LLM_API_KEY or GEMINI_API_KEY is missing.")
            try:
                return await active_agent.respond(slug(customer_name_legacy), raw_message, use_memory)
            except Exception as e:
                raise HTTPException(502, f"The AI provider returned an error: {e}")

        prep = await _prepare_turn(customer_id_in, conv_id_in, raw_message, use_memory, files)
        customer = prep["customer"]
        t0 = time.monotonic()
        recalled_objs = list(prep["local_mems"])
        reply_text = ""
        hindsight_status = "local_fallback"

        if active_agent is not None:
            try:
                sys_ctx = f"Customer: {customer['name']} ({customer['plan']}, {customer['device_info']}), Language: {prep['settings'].get('language', 'English')}{prep['returning_sys']}"
                resp = await active_agent.respond(
                    customer["slug"],
                    prep["llm_prompt"],
                    use_memory=use_memory,
                    extra_memories=[m["content"] for m in prep["local_mems"]],
                    system_context=sys_ctx,
                    history=prep["prev_msgs"],
                    persist_memory=customer.get("email") != "guest@supportmemory.local",
                )
                reply_text = resp["reply"]
                if resp.get("memory") == "ok":
                    hindsight_status = "connected"
                seen_txt = {m["content"].lower() for m in recalled_objs}
                for mtxt in resp.get("memories", []):
                    if mtxt.lower() not in seen_txt:
                        recalled_objs.append({"id": f"hs-{secrets.token_hex(4)}", "content": mtxt, "category": "Past Conversations", "origin": "hindsight", "created_at": prep["now"]})
            except Exception as e:
                raise HTTPException(502, f"The AI provider returned an error: {e}")
        else:
            ro = prep["returning_offer"]
            if ro:
                mem_summary = f" Remembering [1]: {recalled_objs[0]['content']}" if recalled_objs else ""
                prev_summary = (
                    f" from your previous chat \"{ro['lastConversation']['title']}\""
                    if ro.get("lastConversation")
                    else ""
                )
                reply_text = f"Yes, I remember {ro['customerName']}{prev_summary}!{mem_summary} Should I link that previous chat to this one, or keep this chat fresh?"
            elif recalled_objs:
                reply_text = f"Based on your stored memory [1] ({recalled_objs[0]['content']}), let's continue from there."
            elif re.match(r"^(hi|hello|hey|good morning|good afternoon|good evening)[.!?\s]*$", prep["user_text"].strip(), re.I):
                reply_text = "Hello! How can I help you today?"
            else:
                reply_text = f"I've noted your request about \"{prep['user_text'][:90]}\". Could you share a few more details so I can help resolve this right away?"

        elapsed_ms = int((time.monotonic() - t0) * 1000)
        assistant_msg_id, assistant_iso, memory_saved = _finalize_turn(prep, reply_text, recalled_objs, elapsed_ms)

        return {
            "conversation": prep["conv_row"],
            "isNewConversation": prep["is_new"],
            "identifiedCustomer": customer if prep["identified"] else None,
            "returningOffer": prep["returning_offer"],
            "userMessage": {"id": prep["user_msg_id"], "conversation_id": prep["conv_id"], "role": "user", "content": prep["user_text"], "memories": [], "attachments": prep["stored_attachments"], "created_at": prep["now"]},
            "assistantMessage": {"id": assistant_msg_id, "conversation_id": prep["conv_id"], "role": "assistant", "content": reply_text, "memories": recalled_objs, "attachments": [], "response_time_ms": elapsed_ms, "created_at": assistant_iso},
            "memories": recalled_objs,
            "hindsightStatus": hindsight_status,
            "memorySaved": memory_saved,
            "responseTimeMs": elapsed_ms,
        }

    @app.post("/api/tickets", status_code=201)
    async def create_ticket(request: Request):
        body = await request.json()
        cid = str(body.get("customerId", "")).strip()
        title = str(body.get("title", "")).strip()
        if not cid or not title:
            raise HTTPException(400, "customerId and title are required.")
        conn = get_connection()
        try:
            tid = f"tkt-{secrets.token_hex(4)}"
            tnum = f"#{1300 + secrets.randbelow(8500)}"
            now = _now_iso()
            status = str(body.get("status", "Open"))
            conn.execute(
                "INSERT INTO tickets (id, ticket_number, customer_id, conversation_id, title, description, topic, priority, status, created_at, updated_at, resolved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (tid, tnum, cid, body.get("conversationId"), title, str(body.get("description", "")), str(body.get("topic", _format_topic(title))), str(body.get("priority", "Medium")), status, now, now, now if status in ("Resolved", "Closed") else None),
            )
            conn.execute(
                "INSERT INTO customer_activities (id, customer_id, type, title, detail, created_at) VALUES (?, ?, 'ticket', ?, ?, ?)",
                (f"act-{secrets.token_hex(4)}", cid, f"Support ticket {tnum} created", title, now),
            )
            conn.commit()
            return {"ticket": dict(conn.execute("SELECT * FROM tickets WHERE id = ?", (tid,)).fetchone())}
        finally:
            conn.close()

    @app.patch("/api/tickets/{ticket_id}")
    async def update_ticket(ticket_id: str, request: Request):
        body = await request.json()
        conn = get_connection()
        try:
            row = conn.execute("SELECT * FROM tickets WHERE id = ?", (ticket_id,)).fetchone()
            if not row:
                raise HTTPException(404, "Ticket not found.")
            ex = dict(row)
            next_status = str(body.get("status", ex["status"]))
            now = _now_iso()
            conn.execute(
                "UPDATE tickets SET status = ?, updated_at = ?, resolved_at = ? WHERE id = ?",
                (next_status, now, now if next_status in ("Resolved", "Closed") else None, ticket_id),
            )
            conn.commit()
            return {"ok": True, "status": next_status}
        finally:
            conn.close()

    @app.get("/api/memory")
    async def get_memory(customerId: str = "", category: str = "", search: str = ""):
        conn = get_connection()
        try:
            cats = [
                dict(r)
                for r in conn.execute(
                    "SELECT mc.*, (SELECT COUNT(*) FROM memories m WHERE m.category = mc.name) AS count FROM memory_categories mc"
                ).fetchall()
            ]
            sql = "SELECT m.*, c.name AS customer_name, c.customer_code FROM memories m LEFT JOIN customers c ON c.id = m.customer_id WHERE 1=1"
            params: list[Any] = []
            if customerId.strip():
                sql += " AND m.customer_id = ?"
                params.append(customerId.strip())
            if category.strip():
                sql += " AND m.category = ?"
                params.append(category.strip())
            if search.strip():
                pat = f"%{search.strip().lower()}%"
                sql += " AND (LOWER(m.content) LIKE ? OR LOWER(m.bank_id) LIKE ? OR LOWER(COALESCE(c.name, '')) LIKE ?)"
                params.extend([pat, pat, pat])
            sql += " ORDER BY m.created_at DESC"
            memories = [dict(r) for r in conn.execute(sql, params).fetchall()]
            total = conn.execute("SELECT COUNT(*) FROM memories").fetchone()[0]
            sources = conn.execute("SELECT COUNT(DISTINCT bank_id) FROM memories").fetchone()[0]
            latest = conn.execute("SELECT created_at FROM memories ORDER BY created_at DESC LIMIT 1").fetchone()
            mem_chars = conn.execute("SELECT COALESCE(SUM(LENGTH(content)), 0) FROM memories").fetchone()[0]
            msg_chars = conn.execute("SELECT COALESCE(SUM(LENGTH(content)), 0) FROM messages").fetchone()[0]
            used_bytes = mem_chars + msg_chars
            cap = 512 * 1024
            pct = min(100, max(1 if total > 0 else 0, round((used_bytes / cap) * 100)))
            return {
                "totalMemories": total,
                "knowledgeSources": sources,
                "lastUpdated": latest["created_at"] if latest else None,
                "categories": cats,
                "memories": memories,
                "usage": {
                    "usedBytes": used_bytes,
                    "capacityBytes": cap,
                    "percentage": pct,
                    "hindsightConfigured": bool(os.getenv("HINDSIGHT_API_KEY", "").strip()),
                },
            }
        finally:
            conn.close()

    @app.post("/api/memory", status_code=201)
    async def add_memory(request: Request):
        body = await request.json()
        content = str(body.get("content", "")).strip()
        if not content:
            raise HTTPException(400, "Memory content is required.")
        category = str(body.get("category", "Knowledge Base")).strip()
        cid = body.get("customerId") or None
        conn = get_connection()
        try:
            bank_id = f"global-{slugify(category)}"
            if cid:
                c = conn.execute("SELECT slug FROM customers WHERE id = ?", (cid,)).fetchone()
                if c:
                    bank_id = f"customer-{c['slug']}"
            mid = f"mem-{secrets.token_hex(6)}"
            now = _now_iso()
            synced = 0
            ag = get_agent()
            if ag is not None:
                synced = 1 if await ag.remember(bank_id, content) else 0
            conn.execute(
                "INSERT INTO memories (id, customer_id, bank_id, category, content, source, hindsight_synced, created_at) VALUES (?, ?, ?, ?, ?, 'manual', ?, ?)",
                (mid, cid, bank_id, category, content, synced, now),
            )
            conn.commit()
            return {"memory": dict(conn.execute("SELECT * FROM memories WHERE id = ?", (mid,)).fetchone()), "hindsightSynced": bool(synced)}
        finally:
            conn.close()

    @app.patch("/api/memory/categories/{cat_id}")
    async def toggle_category(cat_id: str, request: Request):
        body = await request.json()
        enabled = 1 if body.get("enabled") else 0
        conn = get_connection()
        try:
            cur = conn.execute("UPDATE memory_categories SET enabled = ?, updated_at = ? WHERE id = ?", (enabled, _now_iso(), cat_id))
            conn.commit()
            if cur.rowcount == 0:
                raise HTTPException(404, "Category not found.")
            return {"category": dict(conn.execute("SELECT * FROM memory_categories WHERE id = ?", (cat_id,)).fetchone())}
        finally:
            conn.close()

    @app.delete("/api/memory/{mem_id}")
    async def delete_memory(mem_id: str):
        conn = get_connection()
        try:
            cur = conn.execute("DELETE FROM memories WHERE id = ?", (mem_id,))
            conn.commit()
            if cur.rowcount == 0:
                raise HTTPException(404, "Memory not found.")
            return {"ok": True}
        finally:
            conn.close()

    @app.post("/api/memory/clear")
    async def clear_memory(request: Request):
        body = await request.json()
        if body.get("confirm") is not True:
            raise HTTPException(400, "Confirmation is required.")
        cid = body.get("customerId") or None
        conn = get_connection()
        try:
            if cid:
                cur = conn.execute("DELETE FROM memories WHERE customer_id = ?", (cid,))
            else:
                cur = conn.execute("DELETE FROM memories")
            conn.commit()
            return {"ok": True, "deletedCount": cur.rowcount}
        finally:
            conn.close()

    @app.post("/api/memory/recall-test")
    async def recall_test(request: Request):
        body = await request.json()
        query = str(body.get("query", "")).strip()
        cid = body.get("customerId") or None
        if not query:
            raise HTTPException(400, "Query is required.")
        conn = get_connection()
        try:
            if cid:
                rows = conn.execute(
                    "SELECT id, content, category, source, created_at FROM memories WHERE customer_id = ? OR customer_id IS NULL",
                    (cid,),
                ).fetchall()
                cust_row = conn.execute("SELECT slug FROM customers WHERE id = ?", (cid,)).fetchone()
                bank_id = f"customer-{cust_row['slug']}" if cust_row else "global-knowledge-base"
            else:
                rows = conn.execute("SELECT id, content, category, source, created_at FROM memories").fetchall()
                bank_id = "global-knowledge-base"

            terms = [w for w in re.split(r"[^a-z0-9]+", query.lower()) if len(w) > 2]
            scored = sorted(
                ((sum(4 for t in terms if t in r["content"].lower()), dict(r)) for r in rows),
                key=lambda x: -x[0],
            )
            results = [item for _, item in scored[:8]]
            hs_status = "local_fallback"

            ag = get_agent()
            if ag is not None and ag.memory is not None:
                hs_texts, hs_st = await ag.recall(bank_id, query)
                if hs_st == "ok":
                    hs_status = "connected"
                    seen = {m["content"].lower() for m in results}
                    for txt in hs_texts:
                        if txt.lower() not in seen:
                            results.insert(0, {
                                "id": f"hs-{secrets.token_hex(4)}",
                                "content": txt,
                                "category": "Past Conversations",
                                "source": "hindsight",
                                "created_at": _now_iso(),
                            })
                            seen.add(txt.lower())

            return {"memories": results[:8], "hindsightStatus": hs_status}
        finally:
            conn.close()

    @app.post("/api/memory/test-hindsight")
    async def test_hindsight():
        hs_key = os.getenv("HINDSIGHT_API_KEY", "").strip()
        hs_url = os.getenv("HINDSIGHT_URL") or "https://api.hindsight.vectorize.io"
        if not hs_key:
            return {"configured": False, "connected": False, "url": hs_url, "message": "HINDSIGHT_API_KEY is not set in .env."}
        ag = get_agent()
        if ag is None or ag.memory is None:
            return {"configured": True, "connected": False, "url": hs_url, "message": "Hindsight client unavailable."}
        try:
            _, status = await ag.recall("supportmemory-healthcheck", "ping")
            return {"configured": True, "connected": status == "ok", "url": hs_url, "message": f"Connected to Hindsight at {hs_url}" if status == "ok" else "Could not reach Hindsight API."}
        except Exception as e:
            return {"configured": True, "connected": False, "url": hs_url, "message": str(e)}

    @app.get("/api/analytics")
    async def analytics(time_range: str = Query("30d", alias="range")):
        days = 7 if time_range == "7d" else (90 if time_range == "90d" else (365 if time_range == "all" else 30))
        cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
        conn = get_connection()
        try:
            convs = [dict(r) for r in conn.execute("SELECT * FROM conversations WHERE created_at >= ? ORDER BY created_at ASC", (cutoff,)).fetchall()]
            tickets = [dict(r) for r in conn.execute("SELECT * FROM tickets WHERE created_at >= ?", (cutoff,)).fetchall()]
            avg_sat = conn.execute("SELECT AVG(satisfaction_rating) FROM customers").fetchone()[0]
            sat_pct = round((avg_sat / 5) * 100) if avg_sat else 96
            total_chats = len(convs)
            resolved_tickets = sum(1 for t in tickets if t["status"] in ("Resolved", "Closed"))
            resolved_chats = sum(1 for c in convs if c["status"] in ("Resolved", "Closed"))
            avg_ms = sum(c.get("avg_response_ms") or 1300 for c in convs) / len(convs) if convs else 1300
            avg_sec = round(avg_ms / 1000, 1)

            buckets = 7 if time_range == "7d" else 12
            step_days = max(1, days // buckets)
            series = []
            for i in range(buckets - 1, -1, -1):
                end_dt = datetime.now(timezone.utc) - timedelta(days=i * step_days)
                start_dt = end_dt - timedelta(days=step_days)
                in_b = [c for c in convs if start_dt.isoformat() <= c["created_at"] <= end_dt.isoformat()]
                series.append({
                    "label": end_dt.strftime("%b %d").replace(" 0", " "),
                    "chats": len(in_b),
                    "resolved": sum(1 for c in in_b if c["status"] in ("Resolved", "Closed")),
                })

            topics: dict[str, int] = {"Account Access": 0, "Technical Issue": 0, "Password Reset": 0, "Billing Support": 0}
            for c in convs:
                topics[c["topic"]] = topics.get(c["topic"], 0) + 1
            for t in tickets:
                topics[t["topic"]] = topics.get(t["topic"], 0) + 1
            tot = sum(topics.values()) or 1
            colors = ["#2563eb", "#10b981", "#8b5cf6", "#f59e0b"]
            top_topics = [
                {"name": k, "count": v, "percentage": round((v / tot) * 100), "color": colors[idx % len(colors)]}
                for idx, (k, v) in enumerate(sorted(topics.items(), key=lambda x: -x[1])[:4])
            ]
            res_rate = round((resolved_chats / total_chats) * 100) if total_chats else 100
            top_c = top_topics[0]
            return {
                "stats": {
                    "totalChats": total_chats,
                    "resolvedTickets": resolved_tickets,
                    "totalTickets": len(tickets),
                    "avgResponseSeconds": avg_sec,
                    "customerSatisfaction": sat_pct,
                    "resolutionRate": res_rate,
                },
                "series": series,
                "topTopics": top_topics,
                "commonIssues": top_topics,
                "insights": [
                    f"{total_chats} support chats recorded in the selected period ({res_rate}% resolved).",
                    f"Customers report {sat_pct}% satisfaction with {avg_sec}s average AI response time.",
                    f"{top_c['name']} is the leading support topic ({top_c['percentage']}% of volume).",
                ],
            }
        finally:
            conn.close()

    @app.get("/api/settings")
    async def get_settings():
        conn = get_connection()
        try:
            return {"settings": _get_settings(conn)}
        finally:
            conn.close()

    @app.put("/api/settings")
    async def put_settings(request: Request):
        body = await request.json()
        conn = get_connection()
        try:
            merged = {**_get_settings(conn), **(body or {})}
            now = _now_iso()
            conn.execute(
                "INSERT INTO settings (key, value, updated_at) VALUES ('workspace', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                (json.dumps(merged), now),
            )
            conn.commit()
            return {"settings": merged, "savedAt": now}
        finally:
            conn.close()

    @app.post("/api/settings/reset")
    async def reset_settings():
        conn = get_connection()
        try:
            now = _now_iso()
            conn.execute(
                "INSERT INTO settings (key, value, updated_at) VALUES ('workspace', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                (json.dumps(DEFAULT_SETTINGS), now),
            )
            conn.commit()
            return {"settings": dict(DEFAULT_SETTINGS), "savedAt": now}
        finally:
            conn.close()

    @app.get("/api/security")
    async def get_security():
        conn = get_connection()
        try:
            prof = conn.execute("SELECT id, operator_name, operator_email, updated_at FROM security_profile LIMIT 1").fetchone()
            sessions = [dict(r) for r in conn.execute("SELECT * FROM sessions ORDER BY is_current DESC, last_active_at DESC").fetchall()]
            return {"profile": dict(prof) if prof else None, "sessions": sessions}
        finally:
            conn.close()

    @app.post("/api/security/profile")
    async def update_security_profile(request: Request):
        body = await request.json()
        name = str(body.get("operator_name", "")).strip()
        email = str(body.get("operator_email", "")).strip()
        if not name or not email:
            raise HTTPException(400, "Name and email are required.")
        conn = get_connection()
        try:
            conn.execute("UPDATE security_profile SET operator_name = ?, operator_email = ?, updated_at = ? WHERE id = 'default-operator'", (name, email, _now_iso()))
            conn.commit()
            return {"ok": True}
        finally:
            conn.close()

    @app.post("/api/security/password")
    async def update_password(request: Request):
        body = await request.json()
        pw = str(body.get("newPassword", ""))
        if len(pw) < 8:
            raise HTTPException(400, "Password must be at least 8 characters.")
        salt = secrets.token_hex(16)
        pw_hash = hashlib.scrypt(pw.encode(), salt=salt.encode(), n=16384, r=8, p=1).hex()
        conn = get_connection()
        try:
            now = _now_iso()
            conn.execute("UPDATE security_profile SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = 'default-operator'", (pw_hash, salt, now))
            conn.commit()
            return {"ok": True, "updatedAt": now}
        finally:
            conn.close()

    @app.delete("/api/security/sessions/{sess_id}")
    async def revoke_session(sess_id: str):
        conn = get_connection()
        try:
            conn.execute("DELETE FROM sessions WHERE id = ? AND is_current = 0", (sess_id,))
            conn.commit()
            return {"ok": True}
        finally:
            conn.close()

    @app.get("/api/export-zip")
    async def export_zip():
        buf = io.BytesIO()
        skip_dirs = {"node_modules", ".git", ".venv", "__pycache__", "uploads", ".aistudio"}
        skip_files = {".env", "supportmemory.db", "supportmemory.db-shm", "supportmemory.db-wal"}
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
            for p in BASE_DIR.rglob("*"):
                rel = p.relative_to(BASE_DIR)
                if any(part in skip_dirs for part in rel.parts):
                    continue
                if rel.as_posix().startswith("public/assets/aistudio"):
                    continue
                if p.name in skip_files or (p.name.startswith(".env") and p.name != ".env.example") or p.name.endswith(".zip"):
                    continue
                if p.is_file():
                    zf.write(p, rel.as_posix())
        return Response(
            content=buf.getvalue(),
            media_type="application/zip",
            headers={"Content-Disposition": 'attachment; filename="SupportMemory-Updated.zip"'},
        )

    # Serve built Vite frontend (dist/, bundled server/ui/, or static/index.html fallback)
    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(404, "API route not found.")
        for ui_dir in (DIST_DIR, SERVER_UI_DIR):
            if ui_dir.exists():
                if full_path:
                    candidate = (ui_dir / full_path).resolve()
                    if str(candidate).startswith(str(ui_dir.resolve())) and candidate.is_file():
                        return FileResponse(candidate)
                index_file = ui_dir / "index.html"
                if index_file.is_file():
                    return FileResponse(index_file)
        legacy_index = BASE_DIR / "static" / "index.html"
        if legacy_index.is_file():
            return FileResponse(legacy_index)
        return HTMLResponse(
            "<html><body><h1>SupportMemory</h1><p>Frontend assets were not found. Ensure <code>server/ui/</code> or <code>dist/</code> is present.</p></body></html>"
        )

    return app


app = create_app()

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", "8000")))
