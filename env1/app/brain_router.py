"""U04 Domain Brain Router (ENV 1). Deterministic keyword match on the accepted query.

No match, or a tie at the top score, returns None -> HOLD "No Brain matched".
There is no generic fallback agent.
"""
import re

BRAINS: dict[str, tuple[str, ...]] = {
    "AUTOMATION_WORKFLOW": ("automation", "automate", "workflow", "workflows", "integration", "integrations", "zap", "zaps", "crm flow"),
    "WEBSITE_DEVELOPMENT": ("website", "web site", "ui", "landing page", "web page", "webpage"),
    "SYSTEM_BUILDING": ("system", "app", "full build", "platform", "backend", "back end"),
}

BRAIN_INSTRUCTIONS = {
    "AUTOMATION_WORKFLOW": "Domain Brain: AUTOMATION_WORKFLOW. Scope: automations, workflows, integrations, zaps and CRM flows.",
    "WEBSITE_DEVELOPMENT": "Domain Brain: WEBSITE_DEVELOPMENT. Scope: websites, UI, landing pages and web pages.",
    "SYSTEM_BUILDING": "Domain Brain: SYSTEM_BUILDING. Scope: systems, apps, full builds, platforms and back ends.",
}


def route_brain(accepted_query: str) -> dict:
    text = accepted_query.lower()
    scores: dict[str, list[str]] = {}
    for brain, words in BRAINS.items():
        hits = [w for w in words if re.search(r"(?<![a-z0-9])" + re.escape(w) + r"(?![a-z0-9])", text)]
        scores[brain] = hits
    top = max(len(h) for h in scores.values())
    leaders = [b for b, h in scores.items() if len(h) == top]
    brain = leaders[0] if top > 0 and len(leaders) == 1 else None
    return {"brain": brain, "scores": {b: len(h) for b, h in scores.items()}, "matched_keywords": scores,
            "hold_reason": None if brain else "No Brain matched"}
