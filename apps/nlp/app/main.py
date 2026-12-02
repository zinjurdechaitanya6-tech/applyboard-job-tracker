from typing import List, Optional
from fastapi import FastAPI
from pydantic import BaseModel, Field
from app.extractor import extract_keywords

app = FastAPI(title="Applyboard NLP Service", version="1.0.0")


class KeywordRequest(BaseModel):
    text: str = Field(..., min_length=20, max_length=30000)
    resume_text: Optional[str] = Field(default=None, max_length=30000)


class KeywordResponse(BaseModel):
    keywords: List[str]
    matched_keywords: List[str]
    match_score: Optional[int]
    disclaimer: str


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/nlp/keywords", response_model=KeywordResponse)
def nlp_keywords(payload: KeywordRequest):
    return extract_keywords(payload.text, payload.resume_text)
