"""Offline test of the web API with fakes: python test_server.py"""
from fastapi.testclient import TestClient

from core import SupportAgent
from server import create_app, slug
from test_core import LLM, Memory

with TestClient(create_app(SupportAgent(LLM(), Memory(), "test"))) as c:
    say = lambda who, text: c.post("/api/chat", json={"customer": who, "message": text})
    assert "SupportMemory" in c.get("/").text
    assert say("Ann Lee", "  ").status_code == 400
    assert say("Ann Lee", "clearing cache fixed login crash").json()["memories"] == []
    assert c.post("/api/reset", json={"customer": "Ann Lee"}).json()["ok"]
    assert any("cache" in m for m in say("ann lee", "crashing again").json()["memories"])
    assert say("bob", "hi").json()["memories"] == []
    assert c.get("/api/dashboard").status_code == 200
    assert c.get("/api/customers").status_code == 200
    assert c.get("/api/customers/cust-1234").status_code == 200
    assert c.get("/api/analytics?range=30d").status_code == 200
    assert c.get("/api/memory").status_code == 200
    assert c.get("/api/settings").status_code == 200
assert slug("  Ann  Lee! ") == "ann-lee"
print("Server tests passed")
