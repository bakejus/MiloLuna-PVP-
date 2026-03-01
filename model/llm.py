from fastapi import FastAPI
from pydantic import BaseModel
import uvicorn
import os
from dotenv import load_dotenv

load_dotenv(dotenv_path="../../.env")

PORT = int(os.getenv("MODEL_PORT", 8000))

app = FastAPI()

class AnalyzeRequest(BaseModel):
    text: str

@app.post("/analyze")
async def analyze(req: AnalyzeRequest):
    if not req.text.strip():
        return {"error": "No text provided"}

    return {
        "rating": 7,
        "summary": f"Mock LLM įvertinimas (tekstas: {req.text}).\n\nŠis maistas atrodo vidutiniškas.\n\n✅ Geras baltymų kiekis\n⚠️ Vidutinis angliavandenių kiekis\n❌ Yra dirbtinių konservantų"
    }

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=PORT)
