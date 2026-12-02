import re
from collections import Counter
from typing import Dict, List, Optional

SKILLS_VOCABULARY = [
    "javascript",
    "typescript",
    "react",
    "next.js",
    "node.js",
    "nestjs",
    "python",
    "fastapi",
    "django",
    "postgresql",
    "prisma",
    "redis",
    "bullmq",
    "docker",
    "kubernetes",
    "aws",
    "gcp",
    "azure",
    "graphql",
    "rest api",
    "sql",
    "tailwind",
    "ci/cd",
    "git",
    "testing",
    "jest",
    "playwright",
    "figma",
    "product strategy",
    "system design",
    "microservices",
    "data analysis",
    "machine learning",
    "stakeholder management",
    "cross-functional",
    "leadership",
    "agile",
    "scrum",
    "accessibility",
    "communication",
]

STOPWORDS = {
    "with", "your", "the", "and", "for", "will", "are", "our", "you", "can",
    "this", "that", "have", "from", "role", "team", "their", "they", "into",
    "about", "what", "who", "how", "all", "not", "but", "use", "using",
    "work", "working", "experience", "years", "ability", "strong", "skills",
    "knowledge", "including", "required", "preferred", "plus", "bonus",
    "looking", "join", "help", "build", "building", "across", "within",
}


def extract_keywords(text: str, resume_text: Optional[str] = None, limit: int = 18) -> Dict:
    lower = text.lower()
    vocab_hits: List[str] = [term for term in SKILLS_VOCABULARY if term in lower]

    tokens = re.findall(r"[a-z][a-z+#./-]{2,}", lower)
    counts = Counter(t for t in tokens if t not in STOPWORDS)
    repeated = [
        word
        for word, count in counts.most_common()
        if count > 1 and word not in vocab_hits
    ]

    keywords: List[str] = []
    for item in [*vocab_hits, *repeated]:
        if item not in keywords:
            keywords.append(item)
        if len(keywords) >= limit:
            break

    match_score: Optional[int] = None
    matched_keywords: List[str] = []
    if resume_text and resume_text.strip():
        resume_lower = resume_text.lower()
        matched_keywords = [kw for kw in keywords if kw in resume_lower]
        match_score = round((len(matched_keywords) / len(keywords)) * 100) if keywords else 0

    return {
        "keywords": keywords,
        "matched_keywords": matched_keywords,
        "match_score": match_score,
        "disclaimer": (
            "Heuristic keyword overlap score only — not an ATS guarantee or hiring prediction."
        ),
    }
