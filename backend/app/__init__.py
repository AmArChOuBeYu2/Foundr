"""FOUNDR FastAPI & LangGraph backend package."""

import asyncio
import sys

if sys.platform == "win32":
    policy = asyncio.get_event_loop_policy()
    selector_policy = getattr(asyncio, "WindowsSelectorEventLoopPolicy", None)
    if selector_policy is not None and not isinstance(policy, selector_policy):
        asyncio.set_event_loop_policy(selector_policy())
