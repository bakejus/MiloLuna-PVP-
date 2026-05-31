from typing import Any, List, Literal, Optional
import json
from fastapi import FastAPI, UploadFile, File, HTTPException
from pydantic import BaseModel, Field
import uvicorn
import os
import re
import time
import unicodedata
from pathlib import Path
from urllib.parse import urlparse
from dotenv import load_dotenv
import base64
import math
import io
from PIL import Image, UnidentifiedImageError

from google import genai
from google.genai import types
from google.cloud import vision

load_dotenv()

MODEL_DIR = Path(__file__).resolve().parent
PORT = int(os.getenv("MODEL_PORT", 8000))
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite-preview")
FILE_SEARCH_STORE = os.getenv("GEMINI_FILE_SEARCH_STORE", "").strip()
RAG_DOCS_DIR = Path(os.getenv("RAG_DOCS_DIR", str(MODEL_DIR / "rag_docs")))
SOURCE_METADATA_OVERRIDES_PATH = Path(
    os.getenv("SOURCE_METADATA_OVERRIDES_PATH", str(MODEL_DIR / "source_metadata_overrides.json"))
)

app = FastAPI()


class Pet(BaseModel):
    type: Literal["suo", "kate"]
    name: str
    birthDate: Optional[str] = Field(
        default=None,
        description="Pet birth date from the provided petInfo, ideally as an ISO date string",
    )
    gender: Optional[Literal["male", "female"]] = Field(
        default=None,
        description="Pet gender/sex from the provided petInfo",
    )
    age: Optional[int] = Field(
        default=None,
        description="Legacy age field kept for backward compatibility",
    )
    breed: str = ""
    weight: Optional[float] = None
    allergies: List[str] = []
    intolerances: List[str] = []
    diseases: List[str] = []


class SavedProduct(BaseModel):
    name: str = Field(description="Saved product name from the user's personal list")
    components: List[str] = Field(default_factory=list, description="Known product components from the user's personal list")
    ratingOutcome: Literal["good", "bad", "neutral", "unrated"] = Field(
        default="unrated",
        description="Compact user reaction outcome derived from their product rating",
    )
    ratingReason: str = Field(default="", description="Short user-provided reason for the product rating")
    petName: str = Field(default="", description="Pet name associated with the saved product")
    petType: str = Field(default="", description="Pet type associated with the saved product")
    addedAt: Optional[str] = Field(default=None, description="Optional ISO date when the product was saved")


class PetInfo(BaseModel):
    hasPets: Optional[bool] = None
    pets: List[Pet] = []


class PetAssessment(BaseModel):
    name: str = Field(
        description="Exact pet name from the provided petInfo when available",
    )
    type: Literal["suo", "kate"] = Field(
        description="Pet type copied from the provided petInfo",
    )
    warnings: List[str] = Field(
        default_factory=list,
        description="Warnings that apply only to this pet, such as disease, age, allergy, intolerance, or suitability concerns",
    )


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
    source_refs: list[str] = Field(
        default_factory=list,
        description="Identifiers of grounded sources that support this claim analysis",
    )


class Source(BaseModel):
    id: str = Field(description="Stable source identifier within a single analysis response")
    title: str = Field(description="Human-readable source title")
    uri: str = Field(default="", description="Public or internal URI of the source when available")
    source_link: str = Field(default="", description="Public link users can open when the source is publicly available")
    domain: str = Field(default="", description="Source domain when a URI exists")
    snippet: str = Field(default="", description="Short source excerpt or retrieved text preview")
    authors: List[str] = Field(default_factory=list, description="Optional list of source authors")
    published_at: str = Field(default="", description="Optional publication or release date")
    source_type: Literal["file_search", "web", "unknown"] = Field(
        default="unknown",
        description="Where the source came from",
    )


class AnalyzeRequest(BaseModel):
    text: str
    domain: Optional[Literal["guidelines", "claims", "regulatory", "ingredients"]] = None
    petInfo: Optional[PetInfo] = None
    savedProducts: List[SavedProduct] = Field(default_factory=list)
    detailLevel: Literal["brief", "full"] = "brief"
    existingClaims: List[Claim] = Field(default_factory=list)


class AnalysisResponse(BaseModel):
    title: str = Field(description="Non-empty product title or name (e.g. 'Whiskas Cat Food')")
    components: List[str] = Field(
        default_factory=list,
        description="Label-level product composition ingredients/components as short list strings",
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
    pet_assessments: List[PetAssessment] = Field(
        default_factory=list,
        description="Per-pet suitability warnings. Return one item for each provided pet when petInfo is available.",
    )
    sources: List[Source] = Field(
        default_factory=list,
        description="Grounded sources used during the analysis",
    )
    missing_info: List[str] = Field(
        default_factory=list,
        description="Important information that is missing from the text and would be needed for a stronger assessment",
    )
    errors: List[str] = Field(
        default_factory=list,
        description="General product risks or contradictions that should be surfaced separately from the summary; pet-specific issues belong in pet_assessments warnings",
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
- `title` turi būti netuščias, užbaigtas produkto pavadinimas ar aiški apibendrinta pozicija. Nekirpk pavadinimo sakinio viduryje, nepalik jo pasibaigiančio jungtukais kaip "ir", "su", "and", "with" ar neuždarytu skliaustu.
- `confidence` reiškia, kiek modelis užtikrintas savo analize, o ne kiek produktas saugus:
  `high` = pakanka aiškaus pagrindo iš teksto ar dokumentų bazės;
  `medium` = dalis išvadų pagrįstos, bet trūksta konteksto;
  `low` = tekstas neaiškus, labai neišsamus arba trūksta pagrindo.
- Jei pateikta augintinio informacija, naudok ją kaip papildomą kontekstą.
- Jei pateikta augintinio informacija, joje gali būti `birthDate`, `gender` ir `breed`; naudok juos kaip papildomą kontekstą.
- `breed` yra svarbus: skirtingos veislės gali skirtingai toleruoti ar pasisavinti tą patį maistą, todėl gali būti, kad tas pats produktas vienai veislei tinka geriau nei kitai.
- Jei pagal tekstą, sudėtį ar dokumentų bazę įmanoma, atsižvelk į veislės ypatumus, paveldimas jautrumo rizikas, žinomus virškinimo ar alergijų modelius, ir aiškiai paminėk tai konkretaus augintinio `pet_assessments[].warnings` lauke.
- Jei pateikta kelių augintinių informacija, kiekvieną augintinį vertink atskirai.
- Vertindamas nuskenuotą maistą, konkrečiai palygink sudėtį ir analitines sudedamąsias dalis su kiekvieno augintinio profiliu: rūšimi, veisle, amžiumi, svoriu, alergijomis, netoleravimais ir ligomis.
- Jei sudėtyje ar prieduose yra ingredientas, kuris gali būti netinkamas konkrečiam augintiniui, įrašyk tai į to augintinio `pet_assessments[].warnings`, net jei bendrame produkto teiginių sąraše tai nėra atskiras `claim`.
- Jei maistas pagal etiketę skirtas kitai rūšiai, gyvenimo etapui ar specialiai būklei nei pateiktas augintinis, aiškiai pažymėk tai konkretaus augintinio `warnings`.
- Jei pateikti vartotojo išsaugoti produktai, naudok juos kaip trumpą asmeninį reakcijų kontekstą: palygink naujo produkto komponentus su anksčiau gerai arba blogai įvertintais produktais ir vartotojo nurodytomis priežastimis.
- Pirmiausia surask ir atskirai įvertink etiketės sudėties dalis: `Sudėtis`, `Sudedamosios dalys`, `Analitinės sudedamosios dalys`, `Maistiniai priedai`, `Ingredients`, `Composition`, `Analytical constituents`, `Additives`.
- Jei OCR tekste yra daug kalbų, prioritetą teik lietuviškiems ir angliškiems sudėties blokams. Kitų kalbų pasikartojančius blokus naudok tik tada, kai nėra lietuviško ar angliško atitikmens.
- Visada tikrink sudėties procentus ir formuluotes. Jei priekinis ar rinkodaros teiginys mini konkretų ingredientą, gyvūninį baltymą ar procentą, palygink jį su sudėtimi ir pažymėk riziką, kai procentas neaiškus, taikomas plačiai kategorijai, paslėptas tarp šalutinių produktų, arba gali perdėti realų ingrediento kiekį.
- Neapsiribok rinkodaros frazėmis: vertink ingredientų eiliškumą, įvardytų gyvūninių ingredientų procentus, miglotas kategorijas, šalutinius produktus, augalinius užpildus, cukrus, priedus ir analitines sudedamąsias dalis.
- `components` turi būti ne rinkodaros santrauka, o kuo tikslesnis etiketės sudėties komponentų sąrašas. Iš `Sudėtis` / `Ingredients` / `Composition` bloko grąžink maždaug 8-18 atskirų ingredientų ar komponentų, jei jie matomi: gyvūninius šaltinius, šalutinius produktus, grūdus/krakmolus, daržoves, riebalus/aliejus, mineralus, cukrus, skaidulų šaltinius ir aiškiai įvardytus priedus. Jei etiketėje pateiktas procentas, išsaugok jį trumpai, pvz. "kiauliena 50%", "vištiena 4%", "kvietinės kruopos". Nesujunk visko į vieną plačią kategoriją, jei tekste matomi smulkesni komponentai.
- `summary` pateik labai trumpai, 1-2 sakiniais, daugiausia apie patį produktą, etiketės aiškumą, sudėtį ir pagrindines bendras rizikas. Nerašyk ten, ar produktas tinka konkrečiam augintiniui; tai turi būti `pet_assessments[].warnings`.
- `pet_assessments` lauke grąžink po vieną elementą kiekvienam pateiktam augintiniui ta pačia tvarka, išlaikant tą patį `name` ir `type`.
- Į `pet_assessments[].warnings` dėk tik tam konkrečiam augintiniui taikomas rizikas, neatitikimus ar netinkamumą.
- Jei perspėjimas taikomas abiem augintiniams, pakartok jį abiejuose atitinkamuose `pet_assessments` elementuose.
- Į `errors` dėk tik bendras produkto rizikas, kurios nėra skirtos vienam konkrečiam augintiniui, o tai, ko trūksta tvirtesniam vertinimui, dėk į `missing_info`.
- Į `claims` trauk aiškiai tekste esančius, tiesiogiai iš formuluotės išplaukiančius arba sudėties duomenimis silpnai pagrįstus rizikingus teiginius. Neišgalvok naujų teiginių.
- Nevenk įtraukti miglotų, bendrinių ar abstrakčių rinkodaros teiginių, jei jų neaiškumas, bendrumas ar nepatikrinamumas gali klaidinti vartotoją.
- Jei teiginys skamba kaip pažadas, pranašumo užuomina, natūralumo/kokybės implikacija, sveikatos nauda ar ingredientų kiekio akcentas, jis gali būti `claim`, net jei formuluotė trumpa ar bendra.
- Sudėties problema gali būti `claim`, kai konkretus ingredientas, procentas, ingredientų eiliškumas ar miglota kategorija silpnina ant pakuotės pateiktą įspūdį.
- `claim.text` laikyk kuo artimesnį originaliai formuluotei, venk dublių ir neskaidyk vieno teiginio į kelis beveik vienodus variantus.
- Jei aiškių rizikingų teiginių nėra, grąžink tuščią `claims` masyvą.
- Kiekvienam `claims` elementui pateik bent vieną trumpą, bendro pobūdžio priežastį `reasons` lauke, paaiškinančią, kodėl teiginys rizikingas ar silpnai pagrįstas.
- `claim.reasons` turi kalbėti apie patį teiginį; negrįsk jų vien augintinio alergijomis ar ligomis, jei tai jau atspindėta `errors`.
- Negrąžink kelių `claims`, jei jie iš esmės kartoja tą pačią mintį ar remiasi tuo pačiu teiginiu.
"""

BRIEF_DETAIL_PROMPT = """
ATSAKYMO GYLIS: TRUMPAS
- `summary` pateik 1-2 trumpais sakiniais apie produkto etiketę ir bendrą sudėties aiškumą.
- `claims` priežastys turi būti trumpos; dažniausiai pakanka 1 aiškios priežasties.
- `missing_info` ir `errors` laukuose palik tik svarbiausius punktus, daugiausia po 3.
- Jei sudėties bloke yra aiški procentų, ingredientų ar analitinių duomenų rizika, įtrauk bent vieną tokį `claim` arba `error` net ir trumpoje analizėje.
- Prioritetas: greitai suprantama santrauka, ne ilgas aiškinimas.
"""

FULL_DETAIL_PROMPT = """
ATSAKYMO GYLIS: IŠSAMUS
- `summary` pateik 2-3 sakiniais ir aiškiai paaiškink bendrą produkto/etiketės vertinimą.
- Kiekvienam `claims` elementui pateik 2-4 aiškias priežastis, jei jos pagrįstos tekstu ar dokumentų baze.
- `missing_info` ir `errors` gali turėti daugiau konteksto, bet venk pasikartojimų.
- Detaliau paaiškink, kaip sudėties procentai, ingredientų eiliškumas ir analitinės sudedamosios dalys pagrindžia arba silpnina vertinimą.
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

    Jei pateikta `pets`, `pet_assessments` masyve grąžink tiek pat elementų ta pačia tvarka.
    Nenaudok bendrinių perspėjimų keliems augintiniams viename elemente.
    Jei `breed` yra pateikta, vertink ją kaip svarbų skirtumą tarp panašių augintinių ir nerašyk vienodų rekomendacijų visoms veislėms.
    """

    if req.savedProducts:
        saved_products_context = [
            product.model_dump(exclude_none=True) if hasattr(product, "model_dump") else product
            for product in req.savedProducts
        ]
        prompt += f"""

    VARTOTOJO IŠSAUGOTI PRODUKTAI:
    {json.dumps(saved_products_context, ensure_ascii=False, indent=2)}

    Naudok šį sąrašą tik kaip trumpą asmeninį reakcijų kontekstą. Jei naujas produktas dalijasi komponentais su blogai įvertintais produktais, konkrečiam augintiniui aktualią riziką dėk į jo `pet_assessments[].warnings`. Jei panašumas yra bendras produkto lygio pastebėjimas, paminėk jį trumpai `summary`.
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


def compact_whitespace(value: Any) -> str:
    return " ".join(str(value or "").split()).strip()


def normalize_registry_key(value: Any) -> str:
    text = compact_whitespace(value)
    if not text:
        return ""

    normalized = unicodedata.normalize("NFKD", text)
    ascii_text = normalized.encode("ascii", "ignore").decode("ascii").lower()
    ascii_text = re.sub(r"[^a-z0-9]+", "_", ascii_text).strip("_")
    return ascii_text


def make_ascii_safe(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    ascii_value = normalized.encode("ascii", "ignore").decode("ascii")
    ascii_value = re.sub(r"[^A-Za-z0-9._-]+", "-", ascii_value).strip("-._")
    return ascii_value or "document"


def humanize_source_title(value: str) -> str:
    text = compact_whitespace(str(value or "").replace("_", " ").replace("-", " "))
    if not text:
        return ""

    text = re.sub(r"([a-z])([A-Z])", r"\1 \2", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def load_source_metadata_overrides() -> dict[str, dict[str, Any]]:
    if not SOURCE_METADATA_OVERRIDES_PATH.exists():
        return {}

    try:
        with SOURCE_METADATA_OVERRIDES_PATH.open("r", encoding="utf-8") as file:
            raw_data = json.load(file)
    except Exception as error:
        print(f"Failed to load source metadata overrides: {error}")
        return {}

    normalized_overrides: dict[str, dict[str, Any]] = {}

    if not isinstance(raw_data, dict):
        return normalized_overrides

    for key, value in raw_data.items():
        normalized_key = normalize_registry_key(key)
        if not normalized_key or not isinstance(value, dict):
            continue

        normalized_overrides[normalized_key] = {
            "title": compact_whitespace(value.get("title", "")),
            "authors": [
                compact_whitespace(author)
                for author in (value.get("authors") or [])
                if compact_whitespace(author)
            ],
            "published_at": compact_whitespace(value.get("published_at", "")),
            "source_link": compact_whitespace(value.get("source_link", "")),
        }

    return normalized_overrides


def build_local_source_registry() -> dict[str, dict[str, Any]]:
    registry: dict[str, dict[str, Any]] = {}
    overrides = load_source_metadata_overrides()

    if RAG_DOCS_DIR.exists():
        for pdf_path in sorted(RAG_DOCS_DIR.rglob("*.pdf")):
            if pdf_path.name.startswith("."):
                continue

            original_stem = pdf_path.stem
            safe_stem = make_ascii_safe(original_stem)
            display_title = humanize_source_title(original_stem) or original_stem
            metadata = {
                "title": display_title,
                "authors": [],
                "published_at": "",
                "source_link": "",
            }

            for key_candidate in {
                normalize_registry_key(original_stem),
                normalize_registry_key(pdf_path.name),
                normalize_registry_key(safe_stem),
            }:
                if key_candidate:
                    registry[key_candidate] = metadata

    for override_key, override_value in overrides.items():
        base_metadata = registry.get(override_key, {"title": "", "authors": [], "published_at": ""})
        registry[override_key] = {
            "title": override_value.get("title") or base_metadata.get("title") or humanize_source_title(override_key),
            "authors": override_value.get("authors") or base_metadata.get("authors") or [],
            "published_at": override_value.get("published_at") or base_metadata.get("published_at") or "",
            "source_link": override_value.get("source_link") or base_metadata.get("source_link") or "",
        }

    return registry


LOCAL_SOURCE_REGISTRY = build_local_source_registry()


def build_public_sources_list() -> list[dict[str, Any]]:
    public_sources: list[dict[str, Any]] = []
    matched_override_keys = set()

    if RAG_DOCS_DIR.exists():
        for pdf_path in sorted(RAG_DOCS_DIR.rglob("*.pdf")):
            if pdf_path.name.startswith("."):
                continue

            original_stem = pdf_path.stem
            safe_stem = make_ascii_safe(original_stem)
            base_source = {
                "title": humanize_source_title(original_stem) or original_stem,
                "uri": "",
                "source_link": "",
                "domain": "",
                "snippet": "",
                "authors": [],
                "published_at": "",
                "source_type": "file_search",
            }
            enriched_source = enrich_source_metadata(
                base_source,
                title=original_stem,
                document_name=pdf_path.name,
            )

            matched_candidates = source_registry_candidates(
                title=original_stem,
                document_name=pdf_path.name,
                uri=safe_stem,
            )
            matched_override_keys.update(candidate for candidate in matched_candidates if candidate in LOCAL_SOURCE_REGISTRY)

            public_sources.append({
                "key": normalize_registry_key(pdf_path.name) or normalize_registry_key(original_stem),
                "title": compact_whitespace(enriched_source.get("title", "")),
                "authors": [
                    compact_whitespace(author)
                    for author in (enriched_source.get("authors") or [])
                    if compact_whitespace(author)
                ],
                "published_at": compact_whitespace(enriched_source.get("published_at", "")),
                "source_link": compact_whitespace(enriched_source.get("source_link", "")),
            })

    for key, metadata in LOCAL_SOURCE_REGISTRY.items():
        if key in matched_override_keys:
            continue

        title = compact_whitespace(metadata.get("title", ""))
        if not title:
            continue

        public_sources.append({
            "key": key,
            "title": title,
            "authors": [
                compact_whitespace(author)
                for author in (metadata.get("authors") or [])
                if compact_whitespace(author)
            ],
            "published_at": compact_whitespace(metadata.get("published_at", "")),
            "source_link": compact_whitespace(metadata.get("source_link", "")),
        })

    public_sources_by_signature: dict[str, dict[str, Any]] = {}

    for source in public_sources:
        signature = "||".join(
            [
                source["title"].lower(),
                "|".join(author.lower() for author in source["authors"]),
                source["published_at"].lower(),
                source["source_link"].lower(),
            ]
        )

        existing = public_sources_by_signature.get(signature)
        if existing is None or (source["source_link"] and not existing["source_link"]):
            public_sources_by_signature[signature] = source

    return sorted(public_sources_by_signature.values(), key=lambda item: item["title"].lower())


def get_field(value: Any, *names: str, default=None):
    for name in names:
        if value is None:
            break

        if isinstance(value, dict) and name in value and value[name] is not None:
            return value[name]

        try:
            attr_value = getattr(value, name)
        except Exception:
            attr_value = None

        if attr_value is not None:
            return attr_value

    return default


def to_list(value: Any) -> list[Any]:
    if value is None:
        return []
    if isinstance(value, list):
        return value
    if isinstance(value, tuple):
        return list(value)

    try:
        return list(value)
    except TypeError:
        return []


def compact_text(value: Any, max_length: int = 220) -> str:
    text = compact_whitespace(value)
    if len(text) <= max_length:
        return text
    return text[: max_length - 1].rstrip() + "..."


def normalize_match_text(value: Any) -> str:
    return "".join(char.lower() if char.isalnum() or char.isspace() else " " for char in str(value or ""))


def tokenize_match_text(value: Any) -> list[str]:
    return [token for token in normalize_match_text(value).split() if token]


def extract_domain(uri: str) -> str:
    parsed = urlparse(str(uri or "").strip())
    return parsed.netloc.lower().removeprefix("www.")


def source_registry_candidates(
    *,
    title: str = "",
    uri: str = "",
    document_name: str = "",
) -> list[str]:
    candidates = []

    def add_candidate(value: str):
        normalized = normalize_registry_key(value)
        if normalized and normalized not in candidates:
            candidates.append(normalized)

    title_text = compact_whitespace(title)
    uri_text = compact_whitespace(uri)
    document_name_text = compact_whitespace(document_name)

    if title_text:
        add_candidate(title_text)

    if uri_text:
        parsed_uri = urlparse(uri_text)
        uri_name = Path(parsed_uri.path).name
        if uri_name:
            add_candidate(Path(uri_name).stem)
            add_candidate(uri_name)

    if document_name_text:
        document_tail = document_name_text.split("/")[-1]
        add_candidate(document_tail)

    return candidates


def enrich_source_metadata(
    source: dict[str, Any],
    *,
    title: str = "",
    uri: str = "",
    document_name: str = "",
) -> dict[str, Any]:
    for candidate in source_registry_candidates(title=title, uri=uri, document_name=document_name):
        metadata = LOCAL_SOURCE_REGISTRY.get(candidate)
        if not metadata:
            continue

        enriched_source = {
            **source,
            "title": metadata.get("title") or source.get("title") or title or source.get("uri") or "Šaltinis",
            "authors": metadata.get("authors") or source.get("authors") or [],
            "published_at": metadata.get("published_at") or source.get("published_at") or "",
            "source_link": metadata.get("source_link") or source.get("source_link") or "",
        }
        return enriched_source

    enriched_source = {
        **source,
        "title": source.get("title") or humanize_source_title(title) or source.get("uri") or "Šaltinis",
        "authors": source.get("authors") or [],
        "published_at": source.get("published_at") or "",
        "source_link": source.get("source_link") or "",
    }
    return enriched_source


def normalize_grounding_chunk(chunk: Any) -> dict[str, Any] | None:
    retrieved_context = get_field(chunk, "retrieved_context", "retrievedContext")
    web_chunk = get_field(chunk, "web")

    if retrieved_context is not None:
        uri = compact_text(get_field(retrieved_context, "uri", default=""), 500)
        raw_title = compact_text(
            get_field(retrieved_context, "title", "document_name", "documentName", default=""),
            140,
        )
        document_name = compact_text(get_field(retrieved_context, "document_name", "documentName", default=""), 300)
        title = compact_text(
            raw_title,
            140,
        ) or "Vidinis dokumentas"
        snippet = compact_text(get_field(retrieved_context, "text", default=""))
        source = {
            "title": title,
            "uri": uri,
            "source_link": "",
            "domain": extract_domain(uri),
            "snippet": snippet,
            "authors": [],
            "published_at": "",
            "source_type": "file_search",
        }
        return enrich_source_metadata(source, title=raw_title, uri=uri, document_name=document_name)

    if web_chunk is not None:
        uri = compact_text(get_field(web_chunk, "uri", default=""), 500)
        raw_title = compact_text(get_field(web_chunk, "title", default=""), 140)
        title = raw_title or uri or "Saltinis"
        domain = compact_text(get_field(web_chunk, "domain", default=""), 120) or extract_domain(uri)
        source = {
            "title": title,
            "uri": uri,
            "source_link": "",
            "domain": domain,
            "snippet": "",
            "authors": [],
            "published_at": "",
            "source_type": "web",
        }
        return enrich_source_metadata(source, title=raw_title, uri=uri)

    return None


def build_source_key(source: dict[str, Any]) -> str:
    return "||".join(
        [
            str(source.get("source_type") or "").strip().lower(),
            str(source.get("uri") or "").strip().lower(),
            str(source.get("domain") or "").strip().lower(),
            str(source.get("title") or "").strip().lower(),
        ]
    )


def claim_match_candidates(claim: dict[str, Any]) -> list[tuple[str, int]]:
    claim_text = str(claim.get("text") or "").strip()
    reasons = [
        str(reason or "").strip()
        for reason in (claim.get("reasons") or [])
        if str(reason or "").strip()
    ]

    candidates: list[tuple[str, int]] = []
    if claim_text:
        candidates.append((claim_text, 0))
    candidates.extend((reason, index + 1) for index, reason in enumerate(reasons))
    return candidates


def candidate_overlap_score(reference_text: str, candidate_text: str) -> int:
    normalized_reference = normalize_match_text(reference_text)
    normalized_candidate = normalize_match_text(candidate_text)

    if not normalized_reference.strip() or not normalized_candidate.strip():
        return 0

    if normalized_candidate in normalized_reference or normalized_reference in normalized_candidate:
        return 100

    reference_tokens = set(tokenize_match_text(reference_text))
    candidate_tokens = set(tokenize_match_text(candidate_text))
    if not reference_tokens or not candidate_tokens:
        return 0

    overlap = len(reference_tokens & candidate_tokens)
    if overlap == 0:
        return 0

    coverage = overlap / max(len(candidate_tokens), 1)
    density = overlap / max(len(reference_tokens), 1)

    if overlap >= 3 and coverage >= 0.4:
        return int((coverage * 80) + (density * 20))

    if overlap >= 2 and coverage >= 0.34:
        return int((coverage * 70) + (density * 15))

    if overlap >= 1 and coverage >= 0.6 and len(candidate_tokens) <= 2:
        return int((coverage * 60) + (density * 10))

    return 0


def support_match_score(segment_text: str, claim: dict[str, Any]) -> int:
    best_score = 0

    for candidate, penalty_index in claim_match_candidates(claim):
        score = candidate_overlap_score(segment_text, candidate) - (penalty_index * 8)
        best_score = max(best_score, score)

    return best_score


def source_match_score(source: dict[str, str], claim: dict[str, Any]) -> int:
    source_title = str(source.get("title") or "").strip()
    source_snippet = str(source.get("snippet") or "").strip()
    source_domain = str(source.get("domain") or "").strip()
    source_text = " ".join(part for part in [source_title, source_snippet, source_domain] if part).strip()

    if not source_text:
        return 0

    best_score = 0

    for candidate, penalty_index in claim_match_candidates(claim):
        score = candidate_overlap_score(source_text, candidate) - (penalty_index * 6)
        best_score = max(best_score, score)

    return best_score


def enrich_analysis_with_sources(analysis: dict[str, Any], response: Any) -> dict[str, Any]:
    candidates = to_list(get_field(response, "candidates", default=[]))
    first_candidate = candidates[0] if candidates else None
    grounding_metadata = get_field(first_candidate, "grounding_metadata", "groundingMetadata")

    if grounding_metadata is None:
        analysis["sources"] = []
        for claim in analysis.get("claims", []):
            claim["source_refs"] = []
        return analysis

    grounding_chunks = to_list(
        get_field(grounding_metadata, "grounding_chunks", "groundingChunks", default=[])
    )
    grounding_supports = to_list(
        get_field(grounding_metadata, "grounding_supports", "groundingSupports", default=[])
    )

    sources: list[dict[str, str]] = []
    source_id_by_key: dict[str, str] = {}
    source_id_by_chunk_index: dict[int, str] = {}

    for chunk_index, chunk in enumerate(grounding_chunks):
        normalized_source = normalize_grounding_chunk(chunk)
        if normalized_source is None:
            continue

        source_key = build_source_key(normalized_source) or f"chunk::{chunk_index}"
        source_id = source_id_by_key.get(source_key)

        if not source_id:
            source_id = f"src_{len(sources) + 1}"
            source_id_by_key[source_key] = source_id
            sources.append({
                "id": source_id,
                **normalized_source,
            })

        source_id_by_chunk_index[chunk_index] = source_id

    support_entries = []

    for support in grounding_supports:
        segment = get_field(support, "segment")
        segment_text = compact_text(get_field(segment, "text", default=""), 500)
        chunk_indices = to_list(
            get_field(support, "grounding_chunk_indices", "groundingChunkIndices", default=[])
        )

        source_refs = []
        for chunk_index in chunk_indices:
            try:
                source_id = source_id_by_chunk_index.get(int(chunk_index))
            except (TypeError, ValueError):
                source_id = None

            if source_id and source_id not in source_refs:
                source_refs.append(source_id)

        if segment_text and source_refs:
            support_entries.append({
                "segment_text": segment_text,
                "source_refs": source_refs,
            })

    enriched_claims = []
    source_lookup = {source["id"]: source for source in sources}

    for claim in analysis.get("claims", []):
        claim_scores: dict[str, int] = {}

        for support in support_entries:
            support_score = support_match_score(support["segment_text"], claim)
            if support_score < 18:
                continue

            for source_ref in support["source_refs"]:
                boosted_score = support_score + 18
                claim_scores[source_ref] = max(claim_scores.get(source_ref, 0), boosted_score)

        for source_id, source in source_lookup.items():
            fallback_score = source_match_score(source, claim)
            if fallback_score <= 0:
                continue
            claim_scores[source_id] = max(claim_scores.get(source_id, 0), fallback_score)

        ranked_source_refs = [
            source_id
            for source_id, _ in sorted(
                claim_scores.items(),
                key=lambda item: (-item[1], item[0]),
            )
        ]
        matched_source_refs = [
            source_id
            for source_id in ranked_source_refs
            if claim_scores[source_id] >= 34
        ][:3]

        if not matched_source_refs and ranked_source_refs:
            top_source_id = ranked_source_refs[0]
            top_score = claim_scores[top_source_id]
            top_source = source_lookup.get(top_source_id, {})
            if top_score >= 24 and str(top_source.get("snippet") or "").strip():
                matched_source_refs = [top_source_id]

        enriched_claims.append({
            **claim,
            "source_refs": matched_source_refs,
        })

    analysis["claims"] = enriched_claims
    analysis["sources"] = sources
    return analysis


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

MIN_COVERAGE = 0.25     # object must cover at least 25%
MAX_COVERAGE = 0.85     # ignore full-image false positives
MIN_SCORE = 0.65        # vision confidence threshold


def safe_open_image(image_bytes):
    try:
        img = Image.open(io.BytesIO(image_bytes))
        return img.convert("RGB")
    except UnidentifiedImageError:
        raise HTTPException(status_code=400, detail="Invalid image file")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Image error: {str(e)}")


def get_box_pixels(vertices, w, h):
    xs = [v.x * w for v in vertices]
    ys = [v.y * h for v in vertices]
    return min(xs), min(ys), max(xs), max(ys)


def shrink_box(box, shrink=0.05):
    x1, y1, x2, y2 = box

    w = x2 - x1
    h = y2 - y1

    dx = w * shrink
    dy = h * shrink

    x1 += dx
    y1 += dy
    x2 -= dx
    y2 -= dy

    if x2 <= x1 or y2 <= y1:
        return box

    return (x1, y1, x2, y2)


def should_use_object(obj, box, image_area):
    x1, y1, x2, y2 = box

    if x2 <= x1 or y2 <= y1:
        return False

    area = (x2 - x1) * (y2 - y1)
    coverage = area / image_area
    score = getattr(obj, "score", 0)

    # confidence filter
    if score < MIN_SCORE:
        return False

    # too small (likely barcode / noise)
    if coverage < MIN_COVERAGE:
        return False

    # too large (often false detection)
    if coverage > MAX_COVERAGE:
        return False

    return True


def pick_best_object(objects, width, height):
    image_area = width * height
    center = (width / 2, height / 2)

    best_box = None
    best_score = float("inf")

    for obj in objects:
        try:
            x1, y1, x2, y2 = get_box_pixels(
                obj.bounding_poly.normalized_vertices,
                width,
                height
            )
        except Exception:
            continue

        if not should_use_object(obj, (x1, y1, x2, y2), image_area):
            continue

        cx = (x1 + x2) / 2
        cy = (y1 + y2) / 2

        dist = math.sqrt((cx - center[0])**2 + (cy - center[1])**2)

        area = (x2 - x1) * (y2 - y1)
        coverage = area / image_area

        # scoring: prefer big + centered objects
        score = dist - (coverage * 1000)

        if score < best_score:
            best_score = score
            best_box = (x1, y1, x2, y2)

    return best_box


def crop_image(image, box):
    if not box:
        return image

    w, h = image.size
    x1, y1, x2, y2 = map(int, box)

    x1 = max(0, min(w, x1))
    y1 = max(0, min(h, y1))
    x2 = max(0, min(w, x2))
    y2 = max(0, min(h, y2))

    if x2 <= x1 or y2 <= y1:
        return image

    return image.crop((x1, y1, x2, y2))


def run_ocr(client, image_bytes):
    try:
        response = client.text_detection(
            image=vision.Image(content=image_bytes)
        )

        if response.error and response.error.message:
            raise HTTPException(status_code=500, detail=response.error.message)

        texts = response.text_annotations or []

        return texts[0].description.strip() if texts else ""

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"OCR failed: {str(e)}")


@app.post("/imageToText")
async def image_to_text(file: UploadFile = File(...)):

    try:

        if not file:
            raise HTTPException(status_code=400, detail="No file uploaded")

        if not file.content_type or not file.content_type.startswith("image/"):
            raise HTTPException(status_code=400, detail="Invalid file type")

        image_bytes = await file.read()

        if not image_bytes:
            raise HTTPException(status_code=400, detail="Empty file")


        pil_image = safe_open_image(image_bytes)
        width, height = pil_image.size


        try:
            obj_response = vision_client.object_localization(
                image=vision.Image(content=image_bytes)
            )
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Vision object detection failed: {str(e)}")

        objects = obj_response.localized_object_annotations or []

        cropped_image = pil_image

        if objects:
            best_box = pick_best_object(objects, width, height)

            if best_box:
                small_box = shrink_box(best_box, shrink=0.05)
                cropped_image = crop_image(pil_image, small_box)

        buf = io.BytesIO()
        cropped_image.save(buf, format="PNG")

        image_for_ocr = buf.getvalue()

        if not image_for_ocr:
            raise HTTPException(status_code=500, detail="Failed to encode image")

        text = run_ocr(vision_client, image_for_ocr)

        return {
            "success": True,
            "text": text
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Unexpected error: {str(e)}")




@app.get("/health")
async def health():
    return {
        "ok": True,
        "model": GEMINI_MODEL,
        "file_search_enabled": bool(FILE_SEARCH_STORE),
        "file_search_store": FILE_SEARCH_STORE or None,
    }


@app.get("/sources")
async def sources():
    return {
        "sources": build_public_sources_list(),
    }


@app.post("/analyze")
async def analyze(req: AnalyzeRequest):
    text = (req.text or "").strip()
    if not text:
        return AnalysisResponse(
            title="Nežinomas produktas",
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
        parsed_dict = parsed.model_dump()
        parsed_dict = enrich_analysis_with_sources(parsed_dict, response)

        try:
            grounding = response.candidates[0].grounding_metadata
            print("GROUNDING_METADATA:", grounding)
        except Exception:
            pass

        return parsed_dict

    except Exception as e:
        error_text = repr(e)
        is_503 = "503" in error_text or "UNAVAILABLE" in error_text

        if is_503:
            return AnalysisResponse(
                title="Nežinomas produktas",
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
