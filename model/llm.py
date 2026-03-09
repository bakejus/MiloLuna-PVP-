from typing import List, Literal, Optional
from fastapi import FastAPI
from pydantic import BaseModel, Field
import uvicorn
import os
from dotenv import load_dotenv

from google import genai
from google.genai import types

load_dotenv(dotenv_path="../.env")

PORT = int(os.getenv("MODEL_PORT", 8000))
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3-flash-preview")
FILE_SEARCH_STORE = os.getenv("GEMINI_FILE_SEARCH_STORE", "").strip()

app = FastAPI()

class AnalyzeRequest(BaseModel):
    text: str
    # optional: later you can let the UI pass a narrower domain
    domain: Optional[Literal["guidelines", "claims", "regulatory", "ingredients"]] = None

class Claim(BaseModel):
    text: str
    category: Literal["ingredients", "health", "marketing", "other"]
    risk_level: Literal["low", "medium", "high"]
    reasons: list[str]

class AnalysisResponse(BaseModel):
    rating: int = Field(ge=1, le=10, description="Overall rating from 1 to 10")
    confidence: Literal["low", "medium", "high"]
    summary: str
    claims: List[Claim] = []
    missing_info: List[str] = []
    errors: List[str] = []

BASE_PROMPT = """
Tu esi asistentas, kuris analizuoja gyvūnų maisto etikečių / aprašymų tekstą ir nustato galimai klaidinančios komunikacijos požymius.

Leidžiama naudoti tik:
1. vartotojo pateiktą tekstą;
2. vidinę dokumentų bazę, pateiktą per File Search įrankį.

Nenaudok jokių kitų išorinių šaltinių.
Jei vidinėje dokumentų bazėje nerandi pakankamai susijusios informacijos, tai aiškiai atspindėk confidence ir missing_info laukuose.

SVARBU:
- Visą atsakymą pateik lietuvių kalba.
- Grąžink tik JSON pagal pateiktą schemą. Jokio papildomo teksto.
- rating visada turi būti sveikas skaičius nuo 1 iki 10.
"""

def get_client() -> genai.Client:
    return genai.Client(
        api_key=os.getenv("GEMINI_API_KEY"),
        http_options={"api_version": "v1beta"},
    )

def build_generate_config(domain: Optional[str] = None) -> types.GenerateContentConfig:
    tools = []

    if FILE_SEARCH_STORE:
        file_search_kwargs = {
            "file_search_store_names": [FILE_SEARCH_STORE],
        }

        # optional narrow retrieval by document metadata
        if domain:
            file_search_kwargs["metadata_filter"] = f'domain="{domain}"'

        tools.append(
            types.Tool(
                file_search=types.FileSearch(**file_search_kwargs)
            )
        )

    return types.GenerateContentConfig(
        tools=tools if tools else None,
        response_mime_type="application/json",
        response_schema=AnalysisResponse.model_json_schema(),
        temperature=0.2,
    )

@app.get("/health")
async def health():
    return {
        "ok": True,
        "model": GEMINI_MODEL,
        "file_search_enabled": bool(FILE_SEARCH_STORE),
        "file_search_store": FILE_SEARCH_STORE or None,
    }

@app.post("/analyze")
async def analyze(req: AnalyzeRequest):
    text = (req.text or "").strip()
    if not text:
        return AnalysisResponse(
            rating=1,
            confidence="low",
            summary="Nepateiktas tekstas analizei.",
            missing_info=["Pateikite gyvūnų maisto etiketės arba aprašymo tekstą."],
            errors=["EMPTY_INPUT"]
        ).model_dump()

    client = get_client()

    prompt = f"""{BASE_PROMPT}

VARTOTOJO PATEIKTAS TEKSTAS:
{text}
"""

    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=build_generate_config(req.domain),
        )

        parsed = AnalysisResponse.model_validate_json(response.text)

        # optional debug logging for citations
        try:
            grounding = response.candidates[0].grounding_metadata
            print("GROUNDING_METADATA:", grounding)
        except Exception:
            pass

        return parsed.model_dump()

    except Exception as e:
        return AnalysisResponse(
            rating=1,
            confidence="low",
            summary="Analizė nepavyko dėl modelio arba File Search klaidos.",
            missing_info=["Pabandykite dar kartą arba patikrinkite, ar File Search store sukonfigūruotas teisingai."],
            errors=[repr(e)]
        ).model_dump()

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=PORT)