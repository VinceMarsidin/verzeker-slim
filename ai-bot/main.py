import os

import psycopg
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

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
    bericht: str


@app.get("/")
def status():
    return {"status": "De AI-bot draait"}


@app.post("/chat")
def chat(vraag: Vraag):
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
