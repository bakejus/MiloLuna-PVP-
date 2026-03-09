import os
import time
from pathlib import Path
from dotenv import load_dotenv
from google import genai

load_dotenv(dotenv_path="../.env")

API_KEY = os.getenv("GEMINI_API_KEY")
RAG_DOCS_DIR = os.getenv("RAG_DOCS_DIR", "/app/rag_docs")
EXISTING_STORE = os.getenv("GEMINI_FILE_SEARCH_STORE", "").strip()
STORE_DISPLAY_NAME = os.getenv("GEMINI_FILE_SEARCH_STORE_DISPLAY", "pet-food-rag")

if not API_KEY:
    raise RuntimeError("Missing GEMINI_API_KEY")

client = genai.Client(
    api_key=API_KEY,
    http_options={"api_version": "v1beta"},
)

def wait_for_operation(op):
    while not op.done:
        time.sleep(5)
        op = client.operations.get(op)
    return op

def get_or_create_store():
    if EXISTING_STORE:
        store = client.file_search_stores.get(name=EXISTING_STORE)
        print(f"Using existing store: {store.name}")
        return store

    store = client.file_search_stores.create(
        config={"display_name": STORE_DISPLAY_NAME}
    )
    print(f"Created new store: {store.name}")
    print(f"Add this to .env -> GEMINI_FILE_SEARCH_STORE={store.name}")
    return store

def infer_domain(pdf_path: Path) -> str:
    return pdf_path.parent.name

def upload_pdf(store_name: str, pdf_path: Path):
    domain = infer_domain(pdf_path)

    print(f"Uploading {pdf_path.name} (domain={domain}) ...")

    op = client.file_search_stores.upload_to_file_search_store(
        file=str(pdf_path),
        file_search_store_name=store_name,
        config={
            "display_name": pdf_path.stem,
            "chunking_config": {
                "white_space_config": {
                    "max_tokens_per_chunk": 512,
                    "max_overlap_tokens": 64
                }
            },
            "custom_metadata": [
                {"key": "domain", "string_value": domain},
                {"key": "filename", "string_value": pdf_path.name},
            ],
        },
    )

    wait_for_operation(op)
    print(f"Done: {pdf_path.name}")

def main():
    store = get_or_create_store()
    docs_dir = Path(RAG_DOCS_DIR)

    if not docs_dir.exists():
        raise RuntimeError(f"Docs directory not found: {docs_dir}")

    pdfs = sorted(docs_dir.rglob("*.pdf"))
    if not pdfs:
        raise RuntimeError(f"No PDFs found under: {docs_dir}")

    for pdf in pdfs:
        upload_pdf(store.name, pdf)

    print("\nFinished.")
    print(f"Store name: {store.name}")
    print("Persist this into .env as GEMINI_FILE_SEARCH_STORE if you created a new one.")

if __name__ == "__main__":
    main()