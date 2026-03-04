from typing import List, Literal, Optional
from fastapi import FastAPI
from pydantic import BaseModel, Field
import uvicorn
import os
from dotenv import load_dotenv

from google import genai

load_dotenv(dotenv_path="../../.env")

PORT = int(os.getenv("MODEL_PORT", 8000))

app = FastAPI()

class AnalyzeRequest(BaseModel):
    text: str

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
Nenaudok jokių išorinių šaltinių. Vertink tik pateiktą tekstą.

SVARBU: Visą atsakymą pateik lietuvių kalba.
Grąžink tik JSON pagal pateiktą schemą. Jokio papildomo teksto.

Jei įvesties nepakanka, nustatyk confidence="low" ir missing_info lauke parašyk, ko trūksta, rating: ?
"""

def get_client() -> genai.Client:
    return genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

@app.post("/analyze")
async def analyze(req: AnalyzeRequest):
    #raise Exception("TEST_ERROR")
    text = (req.text or "").strip()
    if not text:
        return AnalysisResponse(
            rating=1,
            confidence="low",
            summary="No text provided.",
            missing_info=["Provide label/product description text for analysis."],
            errors=["EMPTY_INPUT"]
        ).model_dump()
    
    client = get_client()
    model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

    prompt = f"{BASE_PROMPT}\n\nINPUT TEXT:\n{text}"
    
    try:
        response = client.models.generate_content(
            model=model_name,
            contents=prompt,
            config={
                "response_mime_type": "application/json",
                "response_json_schema": AnalysisResponse.model_json_schema(),
                "temperature": 0.2,
            },
        )
        parsed = AnalysisResponse.model_validate_json(response.text)
        return parsed.model_dump()
    
    except Exception as e:
        return AnalysisResponse(
            rating=1,
            confidence="low",
            summary="Analysis failed due to a model/API error.",
            missing_info=["Try again with clearer text, or retry later."],
            errors=[repr(e)]
        ).model_dump()

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=PORT)
