"""Support logic: recall the customer's history from Hindsight, answer with LLM, then remember."""
from __future__ import annotations

import asyncio
import inspect
import logging
import os
from typing import Any

from dotenv import load_dotenv
from openai import AsyncOpenAI

try:
    from hindsight_client import Hindsight
except ImportError:
    Hindsight = None  # type: ignore[assignment]

log = logging.getLogger("support")

PROMPT = (
    "You are SupportMemory, a fast, warm, and genuinely helpful customer support assistant. "
    "Understand the customer's exact intent and question carefully and answer directly and immediately. "
    "Match length to the question: reply concisely in 1 to 3 clear sentences for greetings, clarifying questions, "
    "confirmations, or memory recall questions, and use short numbered steps only when step-by-step troubleshooting is needed. "
    "Use only information the customer explicitly shared, uploaded attachments, conversation history, and saved memories. "
    "Never invent actions, progress, preferences, history, or completed tasks. "
    "When recalling a fact, state the remembered detail naturally and cite its memory number like [1] when helpful. "
    "If a Returning Customer Context block is present, welcome the customer back by name, directly answer their message "
    "using recalled memory, and ask whether they want to continue with their previous topic or start fresh. "
    "Reply in the customer's language, under 140 words."
)


def llm_settings(key: str) -> tuple[str, str]:
    """Pick the provider from the key: xai-... is Grok (xAI), AIza... is Gemini, otherwise Groq."""
    if key.startswith("xai-"):
        return "https://api.x.ai/v1", "grok-4.7"
    if key.startswith("AIza"):
        return "https://generativelanguage.googleapis.com/v1beta/openai/", "gemini-3.5-flash-lite"
    return "https://api.groq.com/openai/v1", "openai/gpt-oss-120b"


def need(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        raise RuntimeError(f"{name} is missing. Add it to your .env file (see .env.example).")
    return value


def resolve_llm_credentials() -> tuple[str, str, str]:
    """Resolve API key, base URL, and model from LLM_API_KEY or GEMINI_API_KEY."""
    llm_key = os.getenv("LLM_API_KEY", "").strip()
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    key = llm_key or gemini_key
    if not key:
        raise RuntimeError("LLM_API_KEY or GEMINI_API_KEY is missing. Add one to your .env file.")
    url, default_model = llm_settings(key)
    model = os.getenv("LLM_MODEL", "").strip() or default_model
    return key, url, model


class SupportAgent:
    def __init__(self, llm: Any = None, memory: Any = None, model: str | None = None):
        load_dotenv()
        if llm is None:
            key, url, resolved_model = resolve_llm_credentials()
            llm = AsyncOpenAI(api_key=key, base_url=url)
            model = resolved_model
        if memory is None:
            hs_key = os.getenv("HINDSIGHT_API_KEY", "").strip()
            if hs_key and Hindsight is not None:
                memory = Hindsight(
                    base_url=os.getenv("HINDSIGHT_URL") or "https://api.hindsight.vectorize.io",
                    api_key=hs_key,
                )
        self.llm = llm
        self.memory = memory
        self.model = model
        self.chats: dict[str, list[dict[str, str]]] = {}
        self.tasks: set[asyncio.Task[Any]] = set()

    async def recall(self, bank: str, text: str) -> tuple[list[str], str]:
        if self.memory is None:
            return [], "local_only"
        try:
            found = await asyncio.wait_for(self.memory.arecall(bank_id=bank, query=text), timeout=0.8)
            results = getattr(found, "results", None) or []
            return [m.text for m in results if getattr(m, "text", None)][:6], "ok"
        except asyncio.TimeoutError:
            log.warning("Recall timed out for %s; using local memory", bank)
            return [], "local_only"
        except Exception as e:
            log.warning("Recall failed for %s: %s", bank, e)
            return [], "error"

    async def remember(self, bank: str, content: str) -> bool:
        if self.memory is None:
            return False
        try:
            # Ensure bank exists cleanly if method is supported
            create_bank = getattr(self.memory, "acreate_bank", None)
            if callable(create_bank):
                try:
                    await create_bank(bank_id=bank, name=bank)
                except Exception:
                    pass
            await self.memory.aretain(bank_id=bank, content=content)
            return True
        except Exception as e:
            log.warning("Retain failed for %s: %s", bank, e)
            return False

    def reset(self, customer: str) -> None:
        """Forget the current chat only. Long-term memory stays in Hindsight."""
        self.chats.pop(f"customer-{customer}", None)

    async def flush(self) -> None:
        if self.tasks:
            await asyncio.gather(*list(self.tasks), return_exceptions=True)

    async def aclose(self) -> None:
        await self.flush()
        if self.memory is not None and hasattr(self.memory, "aclose"):
            res = self.memory.aclose()
            if inspect.isawaitable(res):
                await res

    async def answer(self, customer: str, text: str, use_memory: bool = True) -> str:
        return (await self.respond(customer, text, use_memory))["reply"]

    async def respond(
        self,
        customer: str,
        text: str,
        use_memory: bool = True,
        extra_memories: list[str] | None = None,
        system_context: str = "",
        history: list[dict[str, str]] | None = None,
        persist_memory: bool = True,
    ) -> dict[str, Any]:
        bank = f"customer-{customer}"
        chat = self.chats.setdefault(bank, [])
        active_history = history if history is not None else chat
        asked = active_history[-1]["content"] if active_history else ""

        recalled: list[str] = []
        status = "off"
        if use_memory:
            recalled, status = await self.recall(bank, f"{asked}\n{text}" if asked else text)

        # Merge external/local DB memories without duplicates
        seen = {m.strip().lower() for m in recalled}
        for m in extra_memories or []:
            if m.strip().lower() not in seen:
                recalled.append(m)
                seen.add(m.strip().lower())
        recalled = recalled[:6]

        notes = "\n".join(f"[{i}] {m}" for i, m in enumerate(recalled, 1)) or "None."
        sys_msg = f"{PROMPT}\n{system_context}\n\nMemories:\n{notes}".strip()

        res = await self.llm.chat.completions.create(
            model=self.model,
            messages=[
                {"role": "system", "content": sys_msg},
                *active_history[-14:],
                {"role": "user", "content": text},
            ],
        )
        reply = res.choices[0].message.content or "Sorry, could you say that again?"

        if history is None:
            chat += [{"role": "user", "content": text}, {"role": "assistant", "content": reply}]
            del chat[:-20]

        if use_memory and persist_memory and self.memory is not None:
            note = f"Support asked: {asked}\nCustomer said: {text}" if asked else f"Customer said: {text}"
            task = asyncio.create_task(self.remember(bank, note))
            self.tasks.add(task)
            task.add_done_callback(self.tasks.discard)

        return {"reply": reply, "memories": recalled, "memory": status}

    async def stream_respond(
        self,
        customer: str,
        text: str,
        use_memory: bool = True,
        extra_memories: list[str] | None = None,
        system_context: str = "",
        history: list[dict[str, str]] | None = None,
        persist_memory: bool = True,
    ):
        bank = f"customer-{customer}"
        chat = self.chats.setdefault(bank, [])
        active_history = history if history is not None else chat
        asked = active_history[-1]["content"] if active_history else ""

        recalled: list[str] = []
        status = "off"
        if use_memory:
            recalled, status = await self.recall(bank, f"{asked}\n{text}" if asked else text)

        seen = {m.strip().lower() for m in recalled}
        for m in extra_memories or []:
            if m.strip().lower() not in seen:
                recalled.append(m)
                seen.add(m.strip().lower())
        recalled = recalled[:6]

        notes = "\n".join(f"[{i}] {m}" for i, m in enumerate(recalled, 1)) or "None."
        sys_msg = f"{PROMPT}\n{system_context}\n\nMemories:\n{notes}".strip()

        yield {"type": "recall", "memories": recalled, "memory": status}

        full_reply = ""
        try:
            stream = await self.llm.chat.completions.create(
                model=self.model,
                stream=True,
                messages=[
                    {"role": "system", "content": sys_msg},
                    *active_history[-14:],
                    {"role": "user", "content": text},
                ],
            )
            async for chunk in stream:
                choices = getattr(chunk, "choices", None)
                delta_obj = getattr(choices[0], "delta", None) if choices else None
                delta = getattr(delta_obj, "content", None)
                if delta:
                    full_reply += delta
                    yield {"type": "delta", "text": delta}
        except Exception:
            res = await self.llm.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": sys_msg},
                    *active_history[-14:],
                    {"role": "user", "content": text},
                ],
            )
            full_reply = res.choices[0].message.content or "Sorry, could you say that again?"
            yield {"type": "delta", "text": full_reply}

        reply = full_reply.strip() or "Sorry, could you say that again?"
        if history is None:
            chat += [{"role": "user", "content": text}, {"role": "assistant", "content": reply}]
            del chat[:-20]

        if use_memory and persist_memory and self.memory is not None:
            note = f"Support asked: {asked}\nCustomer said: {text}" if asked else f"Customer said: {text}"
            task = asyncio.create_task(self.remember(bank, note))
            self.tasks.add(task)
            task.add_done_callback(self.tasks.discard)

        yield {"type": "done", "reply": reply, "memories": recalled, "memory": status}
