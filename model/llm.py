from typing import List, Literal, Optional
import json
from fastapi import FastAPI, UploadFile, File, HTTPException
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


class Claim(BaseModel):
    text: str = Field(
        description="The exact risky claim phrase from the user text when possible; keep it short, clickable, and stable across re-analysis",
    )
    category: Literal["ingredients", "health", "marketing", "other"] = Field(
        description="Why the claim is risky: ingredients, health, marketing, or other",
    )
    risk_level: Literal["low", "medium", "high"] = Field(
        description="Risk severity of the claim itself, not the model confidence",
    )
    reasons: list[str] = Field(
        default_factory=list,
        description="Short reasons explaining why the claim is risky or weakly supported",
    )


class AnalyzeRequest(BaseModel):
    text: str
    domain: Optional[Literal["guidelines", "claims", "regulatory", "ingredients"]] = None
    petInfo: Optional[PetInfo] = None
    detailLevel: Literal["brief", "full"] = "brief"
    existingClaims: List[Claim] = Field(default_factory=list)


class AnalysisResponse(BaseModel):
    title: str = Field(description="Non-empty product title or name (e.g. 'Whiskas Cat Food')")
    rating: int = Field(
        ge=1,
        le=10,
        description="Overall reliability rating from 1 to 10, where 1 means very risky/unreliable and 10 means clear, well-supported, and low-risk",
    )
    confidence: Literal["low", "medium", "high"] = Field(
        description="How sure the model is about its analysis based on the provided text and internal document support, not how dangerous the product is",
    )
    detail_level: Literal["brief", "full"] = "brief"
    summary: str = Field(
        description="High-level Lithuanian summary of the product assessment",
    )
    claims: List[Claim] = Field(
        default_factory=list,
        description="Risky or misleading claims found in the text, including vague or generic claims when the vagueness itself is misleading or weakly supported",
    )
    missing_info: List[str] = Field(
        default_factory=list,
        description="Important information that is missing from the text and would be needed for a stronger assessment",
    )
    errors: List[str] = Field(
        default_factory=list,
        description="Concrete risks, contradictions, or pet-specific unsuitability notes that should be surfaced separately from the summary",
    )


AnalyzeRequest.model_rebuild()


BASE_PROMPT = """
Tu analizuoji gyvūnų maisto etikečių ar aprašymų tekstą ir ieškai galimai klaidinančių, silpnai pagrįstų ar rizikingų teiginių.

Naudok tik:
1. vartotojo pateiktą tekstą;
2. vidinę dokumentų bazę per File Search.

Nenaudok jokių kitų šaltinių. Jei informacijos nepakanka, tai aiškiai parodyk `confidence` ir `missing_info` laukuose.

SVARBU:
- Atsakyk tik lietuviškai ir grąžink tik JSON pagal schemą.
- `title` turi būti netuščias produkto pavadinimas ar aiški apibendrinta pozicija.
- `rating` yra bendras patikimumo ir pagrįstumo balas nuo 1 iki 10:
  1 = labai rizikingas, klaidinantis, menkai pagrįstas ar augintiniui netinkamas;
  10 = aiškus, nuoseklus, gerai pagrįstas ir mažai rizikų keliantis.
- Mažink `rating`, jei yra klaidinančių teiginių, sudėties neaiškumų, trūksta svarbios informacijos arba yra pet-specific rizikų. Kelti `rating` galima tik kai tekstas aiškus, konkretus ir be reikšmingų rizikos signalų.
- `confidence` reiškia, kiek modelis užtikrintas savo analize, o ne kiek produktas saugus:
  `high` = pakanka aiškaus pagrindo iš teksto ar dokumentų bazės;
  `medium` = dalis išvadų pagrįstos, bet trūksta konteksto;
  `low` = tekstas neaiškus, labai neišsamus arba trūksta pagrindo.
- Jei pateikta augintinio informacija, naudok ją kaip papildomą kontekstą.
- `summary` pateik aukšto lygio 2-3 sakiniais: bendras įvertinimas ir, jei aktualu, ar produktas tinka augintiniui. Neperkelk ten ilgų ingredientų, alergijų ar pasikartojančių rizikų sąrašų.
- Augintiniui specifines rizikas, neatitikimus ar netinkamumą kelk į `errors`, o tai, ko trūksta tvirtesniam vertinimui, dėk į `missing_info`.
- Į `claims` trauk tik aiškiai tekste esančius arba labai tiesiogiai iš formuluotės išplaukiančius rizikingus teiginius. Neišgalvok naujų teiginių.
- Nevenk įtraukti miglotų, bendrinių ar per abstrakčių teiginių, jei būtent jų neaiškumas, bendrumas ar nepatikrinamumas yra problema.
- Jei teiginys skamba kaip pažadas, pranašumo užuomina ar kokybės implikacija, bet nėra pakankamai konkretus ar pagrįstas, jis gali būti `claim`, net jei formuluotė labai trumpa ar bendra.
- `claim.text` laikyk kuo artimesnį originaliai formuluotei, venk dublių ir neskaidyk vieno teiginio į kelis beveik vienodus variantus.
- Jei aiškių rizikingų teiginių nėra, grąžink tuščią `claims` masyvą.
- Kiekvienam `claims` elementui pateik bent vieną trumpą, bendro pobūdžio priežastį `reasons` lauke, paaiškinančią, kodėl teiginys rizikingas ar silpnai pagrįstas.
- `claim.reasons` turi kalbėti apie patį teiginį; negrįsk jų vien augintinio alergijomis ar ligomis, jei tai jau atspindėta `errors`.
- Negrąžink kelių `claims`, jei jie iš esmės kartoja tą pačią mintį ar remiasi tuo pačiu teiginiu.
"""

BRIEF_DETAIL_PROMPT = """
ATSAKYMO GYLIS: TRUMPAS
- `summary` pateik 1-2 trumpais sakiniais.
- `claims` priežastys turi būti trumpos; dažniausiai pakanka 1 aiškios priežasties.
- `missing_info` ir `errors` laukuose palik tik svarbiausius punktus, daugiausia po 3.
- Prioritetas: greitai suprantama santrauka, ne ilgas aiškinimas.
"""

FULL_DETAIL_PROMPT = """
ATSAKYMO GYLIS: IŠSAMUS
- `summary` pateik 2-4 sakiniais ir aiškiai paaiškink bendrą vertinimą.
- Kiekvienam `claims` elementui pateik 2-4 aiškias priežastis, jei jos pagrįstos tekstu ar dokumentų baze.
- `missing_info` ir `errors` gali turėti daugiau konteksto, bet venk pasikartojimų.
- Jei `claims` jau buvo nustatyti anksčiau, išlaikyk tą patį teiginių rinkinį ir išplėsk paaiškinimus, o ne ieškok naujų silpnų ar ribinių teiginių.
- Prioritetas: gilesnis paaiškinimas, kodėl teiginiai ir rizikos problemiški.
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

    ANKSČIAU NUSTATYTI RIZIKINGI TEIGINIAI (IŠLAIKYK tuos pačius `claim.text` ir tą pačią tvarką, jei jie vis dar pagrįsti):
    {json.dumps(anchored_claims, ensure_ascii=False, indent=2)}

    Jei šie teiginiai vis dar pagrįsti pateiktu tekstu, nepervadink `claim.text` laukų.
    Vietoje to išplėsk `summary`, `reasons`, `errors` ir `missing_info`.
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
        temperature=0.1,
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
            errors=["EMPTY_INPUT"],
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
                detail_level=req.detailLevel,
                summary="Analizė laikinai nepavyko, nes Gemini modelis šiuo metu yra perkrautas.",
                missing_info=[
                    "Pabandykite dar kartą po kelių sekundžių. File Search konfigūracija gali būti tvarkinga, bet modelis laikinai nepasiekiamas."
                ],
                errors=[error_text],
            ).model_dump()

        return AnalysisResponse(
            title="Nežinomas produktas",
            rating=1,
            confidence="low",
            detail_level=req.detailLevel,
            summary="Analizė nepavyko dėl modelio arba File Search klaidos.",
            missing_info=[
                "Pabandykite dar kartą arba patikrinkite, ar GEMINI_FILE_SEARCH_STORE nustatytas teisingai."
            ],
            errors=[error_text],
        ).model_dump()


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=PORT)
