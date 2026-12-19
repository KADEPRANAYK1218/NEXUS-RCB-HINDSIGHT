"""Offline test with fake LLM and memory: python test_core.py"""
import asyncio
from types import SimpleNamespace as NS

from core import SupportAgent, llm_settings


class Memory:
    def __init__(self):
        self.banks = {}

    async def arecall(self, bank_id, query):
        return NS(results=[NS(text=t) for t in self.banks.get(bank_id, [])])

    async def aretain(self, bank_id, content):
        self.banks.setdefault(bank_id, []).append(content)


class LLM:
    def __init__(self):
        self.chat = NS(completions=self)

    async def create(self, model, messages):
        self.messages = list(messages)
        self.system = messages[0]["content"]
        return NS(choices=[NS(message=NS(content="ok"))])


async def main():
    llm, memory = LLM(), Memory()
    agent = SupportAgent(llm, memory, "test")
    await agent.answer("a", "cache clear fixed the crash")
    await agent.answer("a", "crashing again")
    await agent.flush()
    assert any("cache clear" in m["content"] for m in llm.messages[1:])   # same chat
    agent.reset("a")
    await agent.answer("a", "still crashing")
    assert "cache clear" in llm.system                                    # long-term memory
    await agent.answer("b", "hi")
    assert "cache clear" not in str(llm.messages)                         # isolated
    agent.reset("a")
    await agent.answer("a", "hi", use_memory=False)
    assert "cache clear" not in str(llm.messages)
    await agent.flush()
    assert llm_settings("xai-1")[1].startswith("grok")
    assert "groq" in llm_settings("gsk_1")[0]
    assert "generativelanguage" in llm_settings("AIza-test")[0]
    print("All tests passed")


if __name__ == "__main__":
    asyncio.run(main())
