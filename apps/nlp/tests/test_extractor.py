import unittest
from app.extractor import extract_keywords


class TestExtractor(unittest.TestCase):
    def test_extracts_skills_and_computes_heuristic_match_score(self):
        jd = (
            "We are hiring a Senior Engineer with TypeScript, React, Next.js, "
            "PostgreSQL, Prisma, and Docker experience. Strong system design "
            "and communication skills required. TypeScript and PostgreSQL daily."
        )
        resume = "Built TypeScript, React, and PostgreSQL services deployed with Docker."
        result = extract_keywords(jd, resume)

        self.assertIn("typescript", result["keywords"])
        self.assertIn("postgresql", result["keywords"])
        self.assertIn("typescript", result["matched_keywords"])
        self.assertIsInstance(result["match_score"], int)
        self.assertGreater(result["match_score"], 0)
        self.assertIn("Heuristic", result["disclaimer"])


if __name__ == "__main__":
    unittest.main()
