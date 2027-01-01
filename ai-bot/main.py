import json
import logging
import os
import urllib.request

import psycopg
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()  # leest ai-bot/.env
# Ollama draait lokaal: geen API-sleutel nodig
OLLAMA_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
MODEL = os.getenv("OLLAMA_MODEL", "llama3.2:3b")

DATABASE_URL = os.getenv(
    "DATABASE_URL", "postgresql://postgres:postgres@localhost:5433/verzekerslim"
)

app = FastAPI(title="VerzekerSlim AI-bot")
# Alleen de eigen website mag de bot vanuit de browser aanroepen
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["POST"],
    allow_headers=["Content-Type"],
)

# Woorden die we in een vraag herkennen
TYPES = {
    "motor": ["motor", "auto", "voertuig"],
    "reis": ["reis", "vakantie"],
    "woon": ["woon", "huis", "woning"],
    "leven": ["leven"],
}
REGIOS = ["suriname", "guyana", "aruba", "curacao", "bonaire", "trinidad", "jamaica"]


class Vraag(BaseModel):
    bericht: str = Field(min_length=1, max_length=500)


@app.get("/")
def status():
    return {"status": "De AI-bot draait"}


def premie_overzicht():
    with psycopg.connect(DATABASE_URL) as conn:
        rijen = conn.execute(
            """
            select c.name, c.region::text, p.insurance_type::text, p.monthly_premium, p.currency
            from premiums p join companies c on c.id = p.company_id
            order by c.region, p.insurance_type, p.monthly_premium
            """
        ).fetchall()
    return "\n".join(f"{n} | {r} | {s} | {v} {p:.2f} per maand" for n, r, s, p, v in rijen)


def vraag_llm(vraag: str, instructie: str = "") -> str:
    body = {
        "model": MODEL,
        "stream": False,
        "messages": [
            {"role": "system", "content": instructie},
            {"role": "user", "content": vraag},
        ],
        "options": {"temperature": 0.2, "num_ctx": 8192},
    }
    verzoek = urllib.request.Request(
        f"{OLLAMA_URL}/api/chat",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(verzoek, timeout=120) as antwoord:
        return json.load(antwoord)["message"]["content"].strip()


@app.post("/chat")
def chat(vraag: Vraag):
    try:
        antwoord = vraag_llm(
            vraag.bericht,
            "Je bent de assistent van VerzekerSlim. Antwoord kort in het Nederlands, "
            "als platte tekst. Gebruik voor premies en bedrijven alleen deze gegevens. "
            "Staat iets er niet in, zeg dat dan. Zonder genoemd land bedoelt de klant "
            "Suriname.\n\n" + premie_overzicht(),
        )
        if antwoord:
            return {"antwoord": antwoord}
    except Exception:
        logging.exception("Ollama gaf een fout, ik gebruik de trefwoorden")
    return zoek_op_trefwoord(vraag)


def zoek_op_trefwoord(vraag: Vraag):
    tekst = vraag.bericht.lower().replace("ç", "c")
    soort = next((t for t, woorden in TYPES.items() if any(w in tekst for w in woorden)), None)
    if soort is None:
        return {"antwoord": "Welke verzekering zoek je: motor, reis, woon of leven?"}

    regio = next((r for r in REGIOS if r in tekst), "suriname")

    with psycopg.connect(DATABASE_URL) as conn:
        rijen = conn.execute(
            """
            select c.name, p.monthly_premium, p.currency
            from premiums p join companies c on c.id = p.company_id
            where p.insurance_type::text = %s and c.region::text = %s
            order by p.monthly_premium
            limit 3
            """,
            (soort, regio),
        ).fetchall()

    if not rijen:
        return {"antwoord": f"Ik vond geen {soort}verzekering in {regio.title()}."}

    regels = [f"{naam}: {valuta} {premie:.2f} per maand" for naam, premie, valuta in rijen]
    kop = f"Goedkoopste {soort}verzekeringen in {regio.title()}:"
    return {"antwoord": "\n".join([kop, *regels])}


# Volgorde van belang: wat ontbreekt en staat het hoogst, raden we aan
VOLGORDE = ["leven", "woon", "motor", "reis"]


class Profiel(BaseModel):
    soorten: list[str] = Field(max_length=4)  # wat de klant al heeft, geen persoonsgegevens


@app.post("/aanbeveling")
def aanbeveling(profiel: Profiel):
    ontbreekt = [s for s in VOLGORDE if s not in profiel.soorten]
    if not ontbreekt:
        return {"antwoord": "Je hebt alle vier de verzekeringen al."}

    premies = zoek_op_trefwoord(Vraag(bericht=f"{ontbreekt[0]} suriname"))["antwoord"]
    advies = f"Advies: je hebt nog geen {ontbreekt[0]}verzekering.\n{premies}"

    try:
        uitleg = vraag_llm(
            f"Leg in twee korte zinnen in het Nederlands uit waarom een {ontbreekt[0]}verzekering "
            "nuttig kan zijn. Platte tekst, geen bedragen of bedrijfsnamen."
        )
        if uitleg:
            advies = f"{advies}\n\n{uitleg}"
    except Exception:
        logging.exception("Ollama gaf een fout, advies zonder uitleg")
    return {"antwoord": advies}


@app.post("/premies")
def premie_keuzes(vraag: Vraag):
    # Premies met hun id, zodat de klant ze vanuit de zoekbalk kan aanvragen
    tekst = vraag.bericht.lower().replace("ç", "c")
    soort = next((t for t, woorden in TYPES.items() if any(w in tekst for w in woorden)), None)
    if soort is None:
        return []
    regio = next((r for r in REGIOS if r in tekst), "suriname")
    with psycopg.connect(DATABASE_URL) as conn:
        rijen = conn.execute(
            """
            select p.id, c.name, p.monthly_premium, p.currency
            from premiums p join companies c on c.id = p.company_id
            where p.insurance_type::text = %s and c.region::text = %s
            order by p.monthly_premium
            limit 3
            """,
            (soort, regio),
        ).fetchall()
    return [
        {"id": i, "tekst": f"{soort}verzekering bij {naam}: {valuta} {premie:.2f} per maand"}
        for i, naam, premie, valuta in rijen
    ]
