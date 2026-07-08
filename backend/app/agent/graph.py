import json
import re
from typing import TypedDict, Optional, List

from langchain_core.messages import SystemMessage, HumanMessage
from langchain_groq import ChatGroq
from langgraph.graph import StateGraph, START, END

from app.config import get_settings
from app.agent.prompts import EXTRACTION_SYSTEM_PROMPT, FOLLOW_UP_SYSTEM_PROMPT

settings = get_settings()


class AgentState(TypedDict, total=False):
    input_text: str
    extracted: dict
    suggested_follow_ups: List[str]
    assistant_message: str


def _safe_json_parse(raw: str) -> dict:
    """Best-effort JSON parsing: strips ```json fences and grabs the first {...} block."""
    text = raw.strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, re.DOTALL)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                pass
    return {}


def _extract_llm() -> ChatGroq:
    # gemma2-9b-it: fast, cheap, good for structured extraction.
    return ChatGroq(
        model=settings.groq_extract_model,
        api_key=settings.groq_api_key,
        temperature=0,
    )


def _reasoning_llm() -> ChatGroq:
    # llama-3.3-70b-versatile: stronger reasoning for follow-up suggestions.
    return ChatGroq(
        model=settings.groq_reasoning_model,
        api_key=settings.groq_api_key,
        temperature=0.4,
    )


def extract_entities_node(state: AgentState) -> AgentState:
    llm = _extract_llm()
    response = llm.invoke(
        [
            SystemMessage(content=EXTRACTION_SYSTEM_PROMPT),
            HumanMessage(content=state["input_text"]),
        ]
    )
    parsed = _safe_json_parse(response.content)

    return {
        "extracted": {
            "hcp_name": parsed.get("hcp_name"),
            "interaction_type": parsed.get("interaction_type"),
            "sentiment": parsed.get("sentiment"),
            "topics_discussed": parsed.get("topics_discussed"),
            "outcomes": parsed.get("outcomes"),
            "materials": parsed.get("materials") or [],
            "samples": parsed.get("samples") or [],
        }
    }


def suggest_follow_ups_node(state: AgentState) -> AgentState:
    llm = _reasoning_llm()
    context = json.dumps(
        {"original_text": state["input_text"], "extracted": state.get("extracted", {})}
    )
    response = llm.invoke(
        [
            SystemMessage(content=FOLLOW_UP_SYSTEM_PROMPT),
            HumanMessage(content=context),
        ]
    )
    parsed = _safe_json_parse(response.content)

    return {
        "suggested_follow_ups": parsed.get("suggested_follow_ups") or [],
        "assistant_message": parsed.get("assistant_message")
        or "Got it — I've updated the fields I could confidently extract.",
    }


def build_graph():
    graph = StateGraph(AgentState)
    graph.add_node("extract_entities", extract_entities_node)
    graph.add_node("suggest_follow_ups", suggest_follow_ups_node)

    graph.add_edge(START, "extract_entities")
    graph.add_edge("extract_entities", "suggest_follow_ups")
    graph.add_edge("suggest_follow_ups", END)

    return graph.compile()


_compiled_graph = None


def get_agent_graph():
    global _compiled_graph
    if _compiled_graph is None:
        _compiled_graph = build_graph()
    return _compiled_graph


def run_agent(text: str) -> AgentState:
    graph = get_agent_graph()
    result = graph.invoke({"input_text": text})
    return result
