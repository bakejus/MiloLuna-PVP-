from typing import List, Literal, Optional
import json
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
import uvicorn
import os
import time
from dotenv import load_dotenv
import base64

from google import genai
from google.genai import types
from google.cloud import vision

load_dotenv()

PORT = int(os.getenv("MODEL_PORT", 8000))
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite-preview")
FILE_SEARCH_STORE = os.getenv("GEMINI_FILE_SEARCH_STORE", "").strip()

app = FastAPI()



class Pet(BaseModel):
    type: Literal["suo", "kate"]
    name: str
    age: int
    allergies: List[str] = []
    diseases: List[str] = []


class PetInfo(BaseModel):
    hasPets: Optional[bool] = None
    pets: List[Pet] = []


class AnalyzeRequest(BaseModel):
    text: str
    domain: Optional[Literal["guidelines", "claims", "regulatory", "ingredients"]] = None
    petInfo: Optional[PetInfo] = None  #
    detailLevel: Literal["brief", "full"] = "brief"
    existingClaims: List["Claim"] = []


class Claim(BaseModel):
    text: str
    category: Literal["ingredients", "health", "marketing", "other"]
    risk_level: Literal["low", "medium", "high"]
    reasons: list[str]


class AnalysisResponse(BaseModel):
    title: str = Field(description="Non-empty product title or name (e.g. 'Whiskas Cat Food')")
    rating: int = Field(ge=1, le=10, description="Overall rating from 1 to 10")
    confidence: Literal["low", "medium", "high"]
    detail_level: Literal["brief", "full"] = "brief"
    summary: str
    claims: List[Claim] = []
    missing_info: List[str] = []
    errors: List[str] = []


AnalyzeRequest.model_rebuild()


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
- `title` lauke įvesk produkto pavadinimą / prekės ženklą (pvz. "Whiskas Cat Food", "Pro Food", "Purina ONE"). Jei produkto pavadinimas nėra aiškus iš teksto, sudaryk apibendrintą poziciją (pvz. "Vištos mišrainė katėms"). Negali būti tuščias.
- rating visada turi būti sveikas skaičius nuo 1 iki 10.
- Jei pateikta „VARTOTOJO AUGINTINIO INFORMACIJA“, naudok ją kaip kontekstą (pvz. alergijoms / ligoms), jei nepateikta – analizuok bendrai.
- `summary` lauke pateik 2-3 aiškius, natūraliai parašytus sakinius apie bendrą produkto įvertinimą ir, jei yra augintinio informacija, trumpai įvardyk ar produktas tam augintiniui tinkamas.
- `summary` turi likti aukšto lygio: nevardyk išsamių alergijų, ligų, atskirų ingredientų sąrašų ar pasikartojančių rizikų.
- Išsamias su konkretaus augintinio alergijomis, ligomis, amžiumi ar netinkamumu susijusias detales pateik `errors` lauke, o ne `summary`.
- `claim.reasons` lauke koncentruokis į patį teiginį ir jo pagrįstumą, nebekartok visų konkretaus augintinio sveikatos detalių, jei jos jau aktualios `errors` laukui.
- Kiekvienam elementui `claims` masyve pateik bent vieną aiškią, bendro pobūdžio priežastį `reasons` lauke, paaiškinančią, kodėl tas teiginys rizikingas ar nepakankamai pagrįstas pagal etiketę, sudėtį, įrodymų trūkumą ar per stiprų formuluotės pobūdį.
- Net jei yra su konkrečiu augintiniu susijusių rizikų, `claim.reasons` negali būti sudarytas vien tik iš augintinio alergijų ar ligų; turi likti bent viena priežastis, suprantama ir be augintinio konteksto.
"""

BRIEF_DETAIL_PROMPT = """
ATSAKYMO GYLIS: TRUMPAS
- `summary` pateik 1-2 trumpais sakiniais.
- Kiekvienam elementui `claims` masyve pateik tik 1 trumpÄ… ir aiÅ¡kiÄ… prieÅ¾astÄ¯ `reasons` lauke, nebent be antros prieÅ¾asties teiginys bÅ«tÅ³ neaiÅ¡kus.
- `missing_info` ir `errors` laukuose palik tik svarbiausius punktus; daugiausia po 3 elementus.
- Koncentruokis Ä¯ greitai suprantamÄ… santraukÄ…, ne Ä¯ iÅ¡plÄ—stinÄ¯ aiÅ¡kinimÄ….
"""

FULL_DETAIL_PROMPT = """
ATSAKYMO GYLIS: IÅ SAMUS
- `summary` pateik 2-4 sakiniais, aiÅ¡kiai paaiÅ¡kindamas bendrÄ… vertinimÄ….
- Kiekvienam elementui `claims` masyve pateik 2-4 aiÅ¡kias prieÅ¾astis `reasons` lauke, jei jos pagrÄ¯stos pateiktu tekstu ar dokumentÅ³ baze.
- `missing_info` ir `errors` laukuose gali pateikti daugiau konteksto, bet venk pasikartojimÅ³.
- Koncentruokis Ä¯ gilesnÄ¯ paaiÅ¡kinimÄ…, kodÄ—l teiginiai ir rizikos yra problemiÅ¡ki.
"""


def build_prompt(req: AnalyzeRequest, text: str) -> str:
    detail_instructions = FULL_DETAIL_PROMPT if req.detailLevel == "full" else BRIEF_DETAIL_PROMPT
    prompt = f"""{BASE_PROMPT}

    {detail_instructions}

    VARTOTOJO PATEIKTAS TEKSTAS:
    {text}
    """

    if req.petInfo is not None and (req.petInfo.pets or req.petInfo.hasPets is not None):
        pet_context = req.petInfo.model_dump(exclude_none=True)
        prompt += f"""

    VARTOTOJO AUGINTINIO INFORMACIJA:
    {json.dumps(pet_context, ensure_ascii=False, indent=2)}
    """

    if req.detailLevel == "full" and req.existingClaims:
        anchored_claims = [
            claim.model_dump() if hasattr(claim, "model_dump") else claim
            for claim in req.existingClaims
        ]
        prompt += f"""

    ANKSÄŒIAU NUSTATYTI RIZIKINGI TEIGINIAI (IÅ LAIKYK tuos paÄius `claim.text` ir tÄ… paÄiÄ… tvarkÄ…, jei jie vis dar pagrÄ¯sti):
    {json.dumps(anchored_claims, ensure_ascii=False, indent=2)}

    Jei Å¡ie teiginiai vis dar pagrÄ¯sti pateiktu tekstu, nepervadink `claim.text` laukÅ³.
    Vietoje to iÅ¡plÄ—sk `summary`, `reasons`, `errors` ir `missing_info`.
    """

    return prompt


def get_client() -> genai.Client:
    return genai.Client(
        api_key=os.getenv("GEMINI_API_KEY"),
        http_options={"api_version": "v1beta"},
    )

def ensure_service_key_file():
    b64 = os.getenv("GOOGLE_SERVICE_KEY_JSON")

    if not b64:
        print("No GOOGLE_SERVICE_KEY_JSON provided")
        return None

    try:
        decoded = base64.b64decode(b64)
        key_data = json.loads(decoded)

        key_path = "./service-account.json"

        with open(key_path, "w") as f:
            json.dump(key_data, f)

        os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = key_path

        return key_path

    except Exception as e:
        print("Failed to decode service key:", e)
        return None

key_path = ensure_service_key_file()

if key_path:
    vision_client = vision.ImageAnnotatorClient()
else:
    vision_client = None


def build_generate_config(domain: Optional[str] = None) -> types.GenerateContentConfig:
    tools = []

    if FILE_SEARCH_STORE:
        file_search_kwargs = {
            "file_search_store_names": [FILE_SEARCH_STORE],
        }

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


def generate_with_retry(
    client: genai.Client,
    prompt: str,
    config: types.GenerateContentConfig,
    retries: int = 4,
):
    last_error = None

    for attempt in range(retries):
        try:
            print(f"Gemini request attempt {attempt + 1}/{retries} using model: {GEMINI_MODEL}")
            return client.models.generate_content(
                model=GEMINI_MODEL,
                contents=prompt,
                config=config,
            )
        except Exception as e:
            last_error = e
            msg = str(e)
            is_503 = "503" in msg or "UNAVAILABLE" in msg

            if not is_503:
                raise

            if attempt < retries - 1:
                sleep_seconds = 2 ** attempt
                print(f"Gemini temporarily unavailable. Retrying in {sleep_seconds}s...")
                time.sleep(sleep_seconds)
            else:
                raise last_error

@app.post("/imageToText")
async def image_to_text(file: UploadFile = File(...)):
    if not file:
        raise HTTPException(status_code=400, detail="No file uploaded")
        if not file.content_type.startswith("image/"):
            raise HTTPException(status_code=400, detail="Uploaded file is not an image")

    try:
        image_bytes = await file.read()

        image = vision.Image(content=image_bytes)
        response = vision_client.text_detection(image=image)

        if response.error.message:
            raise HTTPException(status_code=500, detail=response.error.message)

        texts = response.text_annotations
        extracted_text = texts[0].description if texts else ""
        return {"text": extracted_text.strip()}

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"OCR failed: {str(e)}")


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
            title="Nežinomas produktas",
            rating=1,
            confidence="low",
            detail_level=req.detailLevel,
            summary="Nepateiktas tekstas analizei.",
            missing_info=["Pateikite gyvūnų maisto etiketės arba aprašymo tekstą."],
            errors=["EMPTY_INPUT"]
        ).model_dump()

    client = get_client()
    prompt = build_prompt(req, text)

    try:
        response = generate_with_retry(
            client=client,
            prompt=prompt,
            config=build_generate_config(req.domain),
        )

        parsed = AnalysisResponse.model_validate_json(response.text).model_copy(
            update={"detail_level": req.detailLevel}
        )

        try:
            grounding = response.candidates[0].grounding_metadata
            print("GROUNDING_METADATA:", grounding)
        except Exception:
            pass

        return parsed.model_dump()

    except Exception as e:
        error_text = repr(e)
        is_503 = "503" in error_text or "UNAVAILABLE" in error_text

        if is_503:
            return AnalysisResponse(
                title="Nežinomas produktas",
                rating=1,
                confidence="low",
                summary="Analizė laikinai nepavyko, nes Gemini modelis šiuo metu yra perkrautas.",
                missing_info=[
                    "Pabandykite dar kartą po kelių sekundžių. File Search konfigūracija gali būti tvarkinga, bet modelis laikinai nepasiekiamas."
                ],
                errors=[error_text]
            ).model_dump()

        return AnalysisResponse(
            title="Nežinomas produktas",
            rating=1,
            confidence="low",
            summary="Analizė nepavyko dėl modelio arba File Search klaidos.",
            missing_info=[
                "Pabandykite dar kartą arba patikrinkite, ar GEMINI_FILE_SEARCH_STORE nustatytas teisingai."
            ],
            errors=[error_text]
        ).model_dump()


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=PORT)
