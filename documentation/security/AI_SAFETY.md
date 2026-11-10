# AI assistant safety

The assistant helps patients understand **their own documented instructions**. It is not a clinician.

## Architecture

```
patient message
  └─ safety classifier (deterministic, runs first, fr/ar/en patterns)
       ├─ URGENT                  → fixed escalation text: SAMU 141 / Protection civile 15 (no model call)
       ├─ REFUSED_CLINICAL_DECISION (dose change, stop treatment, "do I have…", "which medicine…")
       │                          → fixed refusal explaining that only the doctor decides
       └─ INFORMATIONAL
            ├─ patient context  — built server-side from the patient's OWN record only:
            │    active prescriptions (dose, times, instructions, prescriber), documented
            │    dietary instructions and follow-up, discharge recommendations, next appointment, allergies
            ├─ approved knowledge — `knowledge_articles` (locale + keyword retrieval), kept separate
            └─ provider (AiProvider interface)
                 ├─ MockProvider (default): deterministic answers composed only from the context
                 └─ AnthropicProvider: official @anthropic-ai/sdk, model claude-opus-5-5,
                    server-side refusal fallback enabled ("fallbacks": "default")
```

- The assistant is **patient-only** (`ai.assistant` permission) and always uses the caller's own `patientId`. It cannot see another patient.
- **Simulation is explicit:** every answer from the mock provider is flagged `simulated: true`, and the app shows "Mode démonstration (réponses simulées)".
- **External provider gate:** setting `AI_PROVIDER=anthropic` is ignored unless `AI_ALLOW_EXTERNAL_PHI=true` is also set, and the server logs a warning when it ignores it. That flag must be set only after legal, contractual, security and privacy review (cross-border transfer under Law 09-08 and CNDP).
- **Missing information is never treated as absence.** For example: "Your doctor did not record dietary instructions… that does not mean there are none."
- Meal suggestions are offered only when dietary instructions are documented, and they are framed as examples to adapt to those instructions.
- Every answer ends by referring decisions to the doctor or pharmacist (the patient's own community pharmacist, outside S7ETNA, which has no pharmacist role), and lists its sources (prescription, consultation, discharge summary, approved article).
- Conversations, messages (with safety category) and feedback are stored per patient. Queries are audited by category only, never by content.

## Tested guarantees

`apps/api/src/unit.spec.ts` and `apps/api/test/journey.e2e-spec.ts` assert:

- Urgent phrasing in French, English and Arabic is escalated, and the escalation includes 141.
- Requests to change, double or stop a dose, and diagnosis or prescribing questions, are refused.
- Schedule questions are answered from the patient's actual prescription.
- Non-patients cannot use the assistant.

## Known limits

The classifier is pattern-based. It is a conservative first line, not a guarantee, and phrasings it does not anticipate fall through to the provider. Before real use: a clinical review of all fixed texts, a red-team evaluation set in Darija, Arabic, French and English, and monitoring of feedback.
