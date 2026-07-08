import React, { useReducer, useRef, useState, useEffect } from "react";
import {
  ChevronDown,
  Search,
  Beaker,
  Smile,
  Meh,
  Frown,
  Mic,
  Sparkles,
  ArrowUp,
  X,
  Calendar,
  Clock,
  Plus,
  Check,
} from "lucide-react";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

/* ------------------------------------------------------------------ */
/*  Redux-style state management (useReducer, action creators,        */
/*  selectors) — kept dependency-free since the artifact runtime      */
/*  doesn't ship the redux package, but the shape/flow mirrors it.    */
/* ------------------------------------------------------------------ */

const initialState = {
  hcpName: "",
  interactionType: "Meeting",
  date: "2025-04-19",
  time: "19:36",
  attendees: "",
  topics: "",
  materials: [],
  samples: [],
  sentiment: "neutral",
  outcomes: "",
  followUps: [],
  followUpDraft: "",
  aiSuggestions: [
    "Schedule follow-up meeting in 2 weeks",
    "Send OncoBoost Phase III PDF",
    "Add Dr. Sharma to advisory board invite list",
  ],
  chat: [
    {
      role: "assistant",
      text:
        'Log interaction details here (e.g., "Met Dr. Smith, discussed Product X efficacy, positive sentiment, shared brochure") or ask for help.',
    },
  ],
  chatDraft: "",
  isParsing: false,
  justLogged: false,
};

const ACTIONS = {
  SET_FIELD: "form/setField",
  ADD_MATERIAL: "form/addMaterial",
  REMOVE_MATERIAL: "form/removeMaterial",
  ADD_SAMPLE: "form/addSample",
  REMOVE_SAMPLE: "form/removeSample",
  SET_SENTIMENT: "form/setSentiment",
  ADD_FOLLOWUP: "form/addFollowUp",
  REMOVE_FOLLOWUP: "form/removeFollowUp",
  SET_FOLLOWUP_DRAFT: "form/setFollowUpDraft",
  SET_CHAT_DRAFT: "chat/setDraft",
  PUSH_CHAT: "chat/push",
  START_PARSE: "chat/startParse",
  APPLY_PARSE: "chat/applyParse",
  RESET_FORM: "form/reset",
  FLASH_LOGGED: "form/flashLogged",
};

function reducer(state, action) {
  switch (action.type) {
    case ACTIONS.SET_FIELD:
      return { ...state, [action.field]: action.value };

    case ACTIONS.ADD_MATERIAL:
      return {
        ...state,
        materials: [...state.materials, action.payload],
      };
    case ACTIONS.REMOVE_MATERIAL:
      return {
        ...state,
        materials: state.materials.filter((_, i) => i !== action.index),
      };

    case ACTIONS.ADD_SAMPLE:
      return { ...state, samples: [...state.samples, action.payload] };
    case ACTIONS.REMOVE_SAMPLE:
      return {
        ...state,
        samples: state.samples.filter((_, i) => i !== action.index),
      };

    case ACTIONS.SET_SENTIMENT:
      return { ...state, sentiment: action.value };

    case ACTIONS.ADD_FOLLOWUP: {
      const text = action.payload.trim();
      if (!text) return state;
      return {
        ...state,
        followUps: [...state.followUps, text],
        aiSuggestions: state.aiSuggestions.filter((s) => s !== text),
        followUpDraft:
          action.source === "draft" ? "" : state.followUpDraft,
      };
    }
    case ACTIONS.REMOVE_FOLLOWUP:
      return {
        ...state,
        followUps: state.followUps.filter((_, i) => i !== action.index),
      };
    case ACTIONS.SET_FOLLOWUP_DRAFT:
      return { ...state, followUpDraft: action.value };

    case ACTIONS.SET_CHAT_DRAFT:
      return { ...state, chatDraft: action.value };
    case ACTIONS.PUSH_CHAT:
      return { ...state, chat: [...state.chat, action.payload] };
    case ACTIONS.START_PARSE:
      return { ...state, isParsing: true };

    case ACTIONS.APPLY_PARSE:
      return {
        ...state,
        isParsing: false,
        ...action.payload,
      };

    case ACTIONS.FLASH_LOGGED:
      return { ...state, justLogged: action.value };

    case ACTIONS.RESET_FORM:
      return { ...initialState, chat: state.chat };

    default:
      return state;
  }
}

/* ------------------------------------------------------------------ */
/*  Lightweight "AI" entity extraction — deterministic heuristics so   */
/*  the assistant panel feels alive without calling out to a real     */
/*  model.                                                             */
/* ------------------------------------------------------------------ */

function parseUtterance(raw) {
  const text = raw.trim();
  const patch = {};
  const found = [];

  const nameMatch = text.match(
    /\b(Dr\.?\s+[A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?)/
  );
  if (nameMatch) {
    patch.hcpName = nameMatch[1].replace(/^Dr\.?/, "Dr.");
    found.push(`HCP: ${patch.hcpName}`);
  }

  if (/positive/i.test(text)) {
    patch.sentiment = "positive";
    found.push("Sentiment: Positive");
  } else if (/negative/i.test(text)) {
    patch.sentiment = "negative";
    found.push("Sentiment: Negative");
  } else if (/neutral/i.test(text)) {
    patch.sentiment = "neutral";
    found.push("Sentiment: Neutral");
  }

  const materialMatch = text.match(
    /shared (?:a |an |the )?([a-zA-Z0-9 ]+?)(?:\.|,|$)/i
  );
  if (materialMatch) {
    const m = materialMatch[1].trim();
    if (m) found.push(`Material: ${m}`);
  }

  const discussMatch = text.match(
    /discuss(?:ed)?\s(?:about\s)?([a-zA-Z0-9 ,'-]+?)(?:,|\.|$| shared| positive| negative| neutral)/i
  );
  if (discussMatch) {
    patch.topics = discussMatch[1].trim();
    found.push(`Topic: ${patch.topics}`);
  } else if (!/^\s*$/.test(text)) {
    patch.topics = text;
  }

  return { patch, found, material: materialMatch ? materialMatch[1].trim() : null };
}

/* ------------------------------------------------------------------ */
/*  Small presentational helpers                                       */
/* ------------------------------------------------------------------ */

function FieldLabel({ children }) {
  return (
    <label className="block text-[11px] font-semibold tracking-wide text-slate-500 uppercase mb-1.5">
      {children}
    </label>
  );
}

function SectionEyebrow({ children }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <span className="text-[11px] font-bold tracking-[0.14em] text-teal-700 uppercase">
        {children}
      </span>
      <span className="h-px flex-1 bg-slate-200" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

export default function LogHCPInteraction() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const chatEndRef = useRef(null);
  const [materialInput, setMaterialInput] = useState("");
  const [sampleInput, setSampleInput] = useState("");
  const [showMaterialInput, setShowMaterialInput] = useState(false);
  const [showSampleInput, setShowSampleInput] = useState(false);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [state.chat, state.isParsing]);

  const setField = (field, value) =>
    dispatch({ type: ACTIONS.SET_FIELD, field, value });

  function handleAddMaterial() {
    if (!materialInput.trim()) return;
    dispatch({ type: ACTIONS.ADD_MATERIAL, payload: materialInput.trim() });
    setMaterialInput("");
    setShowMaterialInput(false);
  }

  function handleAddSample() {
    if (!sampleInput.trim()) return;
    dispatch({ type: ACTIONS.ADD_SAMPLE, payload: sampleInput.trim() });
    setSampleInput("");
    setShowSampleInput(false);
  }

  function handleAddFollowUpFromDraft() {
    dispatch({
      type: ACTIONS.ADD_FOLLOWUP,
      payload: state.followUpDraft,
      source: "draft",
    });
  }

  function handleSuggestionClick(s) {
    dispatch({ type: ACTIONS.ADD_FOLLOWUP, payload: s });
  }

  async function handleLog() {
    if (!state.hcpName.trim()) {
      dispatch({
        type: ACTIONS.PUSH_CHAT,
        payload: { role: "assistant", text: "Add an HCP name before logging." },
      });
      return;
    }

    const body = {
      hcp_name: state.hcpName,
      interaction_type: state.interactionType,
      interaction_date: state.date,
      interaction_time: state.time.length === 5 ? `${state.time}:00` : state.time,
      attendees: state.attendees || null,
      topics_discussed: state.topics || null,
      outcomes: state.outcomes || null,
      sentiment: state.sentiment,
      materials: state.materials,
      samples: state.samples,
      follow_ups: state.followUps,
    };

    try {
      const res = await fetch(`${API_BASE_URL}/api/interactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`Save failed (${res.status})`);

      dispatch({ type: ACTIONS.FLASH_LOGGED, value: true });
      dispatch({
        type: ACTIONS.PUSH_CHAT,
        payload: {
          role: "assistant",
          text: `Interaction with ${state.hcpName} logged successfully.`,
        },
      });
      setTimeout(() => dispatch({ type: ACTIONS.FLASH_LOGGED, value: false }), 2200);
    } catch (err) {
      dispatch({
        type: ACTIONS.PUSH_CHAT,
        payload: {
          role: "assistant",
          text: "Couldn't reach the server to save this interaction. Check that the backend is running.",
        },
      });
    }
  }

  async function handleChatSubmit() {
    const text = state.chatDraft.trim();
    if (!text) return;

    dispatch({ type: ACTIONS.PUSH_CHAT, payload: { role: "user", text } });
    dispatch({ type: ACTIONS.SET_CHAT_DRAFT, value: "" });
    dispatch({ type: ACTIONS.START_PARSE });

    try {
      const res = await fetch(`${API_BASE_URL}/api/agent/parse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error(`Agent request failed (${res.status})`);
      const data = await res.json();

      const patch = {};
      if (data.hcp_name) patch.hcpName = data.hcp_name;
      if (data.interaction_type) patch.interactionType = data.interaction_type;
      if (data.sentiment) patch.sentiment = data.sentiment;
      if (data.topics_discussed) patch.topics = data.topics_discussed;
      if (data.outcomes) patch.outcomes = data.outcomes;

      dispatch({ type: ACTIONS.APPLY_PARSE, payload: patch });
      (data.materials || []).forEach((m) =>
        dispatch({ type: ACTIONS.ADD_MATERIAL, payload: m })
      );
      (data.samples || []).forEach((s) =>
        dispatch({ type: ACTIONS.ADD_SAMPLE, payload: s })
      );
      if (data.suggested_follow_ups?.length) {
        dispatch({
          type: ACTIONS.APPLY_PARSE,
          payload: {
            aiSuggestions: [
              ...new Set([...state.aiSuggestions, ...data.suggested_follow_ups]),
            ],
          },
        });
      }

      dispatch({
        type: ACTIONS.PUSH_CHAT,
        payload: {
          role: "assistant",
          text: data.assistant_message || "Got it — updated the fields I could extract.",
        },
      });
    } catch (err) {
      // Backend not reachable (e.g. not running locally yet) — fall back to
      // a lightweight local heuristic so the UI still feels responsive.
      const { patch, found, material } = parseUtterance(text);
      if (material) dispatch({ type: ACTIONS.ADD_MATERIAL, payload: material });
      dispatch({ type: ACTIONS.APPLY_PARSE, payload: patch });
      dispatch({
        type: ACTIONS.PUSH_CHAT,
        payload: {
          role: "assistant",
          text:
            found.length > 0
              ? `(Offline mode — backend unreachable) Updated ${found.join(", ")}.`
              : "(Offline mode — backend unreachable) Noted that under Topics Discussed.",
        },
      });
    }
  }

  const sentimentOptions = [
    { key: "positive", label: "Positive", icon: Smile, color: "text-emerald-600", ring: "ring-emerald-500", bg: "bg-emerald-50" },
    { key: "neutral", label: "Neutral", icon: Meh, color: "text-amber-600", ring: "ring-amber-500", bg: "bg-amber-50" },
    { key: "negative", label: "Negative", icon: Frown, color: "text-rose-600", ring: "ring-rose-500", bg: "bg-rose-50" },
  ];

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 font-sans">
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-teal-700 uppercase mb-1">
            <Beaker size={13} strokeWidth={2.5} />
            HCP Engagement
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Log HCP Interaction
          </h1>
        </div>

        <div className="grid grid-cols-[1fr_320px] md:grid-cols-[1fr_360px] gap-5 items-start">
          {/* ---------------------------------------------------- */}
          {/* Left: Interaction Details form                       */}
          {/* ---------------------------------------------------- */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
            <SectionEyebrow>Interaction Details</SectionEyebrow>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <FieldLabel>HCP Name</FieldLabel>
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={state.hcpName}
                    onChange={(e) => setField("hcpName", e.target.value)}
                    placeholder="Search or select HCP..."
                    className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition"
                  />
                </div>
              </div>
              <div>
                <FieldLabel>Interaction Type</FieldLabel>
                <div className="relative">
                  <select
                    value={state.interactionType}
                    onChange={(e) => setField("interactionType", e.target.value)}
                    className="w-full appearance-none pl-3 pr-9 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition"
                  >
                    <option>Meeting</option>
                    <option>Call</option>
                    <option>Conference</option>
                    <option>Email</option>
                  </select>
                  <ChevronDown
                    size={15}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <FieldLabel>Date</FieldLabel>
                <div className="relative">
                  <input
                    type="date"
                    value={state.date}
                    onChange={(e) => setField("date", e.target.value)}
                    className="w-full pl-3 pr-9 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition"
                  />
                </div>
              </div>
              <div>
                <FieldLabel>Time</FieldLabel>
                <input
                  type="time"
                  value={state.time}
                  onChange={(e) => setField("time", e.target.value)}
                  className="w-full pl-3 pr-9 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition"
                />
              </div>
            </div>

            <div className="mb-4">
              <FieldLabel>Attendees</FieldLabel>
              <input
                value={state.attendees}
                onChange={(e) => setField("attendees", e.target.value)}
                placeholder="Enter names or search..."
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition"
              />
            </div>

            <div className="mb-4">
              <div className="flex items-center justify-between mb-1.5">
                <FieldLabel>Topics Discussed</FieldLabel>
              </div>
              <textarea
                value={state.topics}
                onChange={(e) => setField("topics", e.target.value)}
                placeholder="Enter key discussion points..."
                rows={3}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition resize-y"
              />
              <button
                type="button"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md px-2.5 py-1.5 transition"
              >
                <Mic size={12} />
                Summarize from Voice Note
                <span className="text-slate-400 font-normal">(Requires Consent)</span>
              </button>
            </div>

            {/* Materials / Samples */}
            <div className="grid grid-cols-1 gap-4 mb-5">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <FieldLabel>Materials Shared</FieldLabel>
                  {!showMaterialInput && (
                    <button
                      onClick={() => setShowMaterialInput(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 border border-teal-200 bg-teal-50 hover:bg-teal-100 rounded-md px-2.5 py-1.5 transition"
                    >
                      <Search size={12} /> Search/Add
                    </button>
                  )}
                </div>
                {showMaterialInput && (
                  <div className="flex gap-2 mb-2">
                    <input
                      autoFocus
                      value={materialInput}
                      onChange={(e) => setMaterialInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddMaterial()}
                      placeholder="Material name..."
                      className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                    />
                    <button
                      onClick={handleAddMaterial}
                      className="px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition"
                    >
                      Add
                    </button>
                  </div>
                )}
                {state.materials.length === 0 ? (
                  <p className="text-xs italic text-slate-400">No materials added.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {state.materials.map((m, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 text-xs font-medium bg-slate-100 text-slate-700 rounded-full pl-2.5 pr-1.5 py-1"
                      >
                        {m}
                        <button
                          onClick={() =>
                            dispatch({ type: ACTIONS.REMOVE_MATERIAL, index: i })
                          }
                          className="text-slate-400 hover:text-slate-700"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <FieldLabel>Samples Distributed</FieldLabel>
                  {!showSampleInput && (
                    <button
                      onClick={() => setShowSampleInput(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 border border-teal-200 bg-teal-50 hover:bg-teal-100 rounded-md px-2.5 py-1.5 transition"
                    >
                      <Beaker size={12} /> Add Sample
                    </button>
                  )}
                </div>
                {showSampleInput && (
                  <div className="flex gap-2 mb-2">
                    <input
                      autoFocus
                      value={sampleInput}
                      onChange={(e) => setSampleInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddSample()}
                      placeholder="Sample name..."
                      className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                    />
                    <button
                      onClick={handleAddSample}
                      className="px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition"
                    >
                      Add
                    </button>
                  </div>
                )}
                {state.samples.length === 0 ? (
                  <p className="text-xs italic text-slate-400">No samples added.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {state.samples.map((s, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 text-xs font-medium bg-slate-100 text-slate-700 rounded-full pl-2.5 pr-1.5 py-1"
                      >
                        {s}
                        <button
                          onClick={() =>
                            dispatch({ type: ACTIONS.REMOVE_SAMPLE, index: i })
                          }
                          className="text-slate-400 hover:text-slate-700"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Sentiment */}
            <div className="mb-5">
              <FieldLabel>Observed/Inferred HCP Sentiment</FieldLabel>
              <div className="flex gap-2">
                {sentimentOptions.map(({ key, label, icon: Icon, color, ring, bg }) => {
                  const active = state.sentiment === key;
                  return (
                    <button
                      key={key}
                      onClick={() => dispatch({ type: ACTIONS.SET_SENTIMENT, value: key })}
                      className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg border text-sm font-medium transition ${
                        active
                          ? `${bg} border-transparent ring-2 ${ring} ${color}`
                          : "border-slate-200 text-slate-500 hover:bg-slate-50"
                      }`}
                    >
                      <Icon size={16} />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mb-5">
              <FieldLabel>Outcomes</FieldLabel>
              <textarea
                value={state.outcomes}
                onChange={(e) => setField("outcomes", e.target.value)}
                placeholder="Key outcomes or agreements..."
                rows={2}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition resize-y"
              />
            </div>

            <div>
              <FieldLabel>Follow-up Actions</FieldLabel>
              <div className="flex gap-2 mb-2">
                <input
                  value={state.followUpDraft}
                  onChange={(e) =>
                    dispatch({ type: ACTIONS.SET_FOLLOWUP_DRAFT, value: e.target.value })
                  }
                  onKeyDown={(e) => e.key === "Enter" && handleAddFollowUpFromDraft()}
                  placeholder="Enter next steps or tasks..."
                  className="flex-1 px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition"
                />
                <button
                  onClick={handleAddFollowUpFromDraft}
                  className="px-3 rounded-lg border border-slate-300 text-slate-500 hover:bg-slate-50 transition"
                >
                  <Plus size={16} />
                </button>
              </div>

              {state.followUps.length > 0 && (
                <ul className="mb-3 space-y-1.5">
                  {state.followUps.map((f, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between text-sm bg-teal-50/70 text-teal-800 rounded-md px-3 py-2"
                    >
                      <span className="flex items-center gap-2">
                        <Check size={13} className="text-teal-600" />
                        {f}
                      </span>
                      <button
                        onClick={() =>
                          dispatch({ type: ACTIONS.REMOVE_FOLLOWUP, index: i })
                        }
                        className="text-teal-400 hover:text-teal-700"
                      >
                        <X size={13} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {state.aiSuggestions.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase mb-1.5">
                    AI Suggested Follow-ups
                  </p>
                  <div className="space-y-1">
                    {state.aiSuggestions.map((s, i) => (
                      <button
                        key={i}
                        onClick={() => handleSuggestionClick(s)}
                        className="w-full flex items-center gap-2 text-left text-sm text-teal-700 hover:text-teal-900 hover:bg-teal-50 rounded-md px-2 py-1.5 transition"
                      >
                        <Plus size={13} className="text-teal-500 shrink-0" />
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ---------------------------------------------------- */}
          {/* Right: AI Assistant panel                            */}
          {/* ---------------------------------------------------- */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col h-[calc(100vh-140px)] sticky top-6">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-teal-600 flex items-center justify-center shrink-0">
                <Sparkles size={14} className="text-white" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 leading-tight">
                  AI Assistant
                </p>
                <p className="text-[11px] text-slate-400 leading-tight">
                  Log interaction via chat
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {state.chat.map((m, i) => (
                <div
                  key={i}
                  className={`max-w-[92%] rounded-xl px-3 py-2.5 text-sm leading-snug ${
                    m.role === "assistant"
                      ? "bg-slate-100 text-slate-700"
                      : "bg-teal-600 text-white ml-auto"
                  }`}
                >
                  {m.text}
                </div>
              ))}
              {state.isParsing && (
                <div className="max-w-[70%] bg-slate-100 text-slate-400 rounded-xl px-3 py-2.5 text-sm flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.2s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.1s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" />
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <div className="p-3 border-t border-slate-200">
              <div className="flex items-center gap-2 mb-2.5">
                <input
                  value={state.chatDraft}
                  onChange={(e) =>
                    dispatch({ type: ACTIONS.SET_CHAT_DRAFT, value: e.target.value })
                  }
                  onKeyDown={(e) => e.key === "Enter" && handleChatSubmit()}
                  placeholder="Describe interaction..."
                  className="flex-1 px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 transition"
                />
                <button
                  onClick={handleChatSubmit}
                  className="w-9 h-9 shrink-0 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-900 text-white transition"
                >
                  <ArrowUp size={16} />
                </button>
              </div>
              <button
                onClick={handleLog}
                className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition ${
                  state.justLogged
                    ? "bg-emerald-600 text-white"
                    : "bg-amber-500 hover:bg-amber-600 text-white"
                }`}
              >
                {state.justLogged ? (
                  <>
                    <Check size={15} /> Logged
                  </>
                ) : (
                  "Log Interaction"
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
