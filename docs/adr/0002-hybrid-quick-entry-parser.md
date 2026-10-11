# Hybrid Three-Tier Quick-Entry Parser

Stack parses natural-language transaction strings using a zero-latency local regex parser first (Tier 1), falls back to client-side Gemini 1.5 Flash only when enabled by the user with their own free API key and when regex cannot resolve the input (Tier 2), and provides a tactile manual numpad modal (Tier 3). This guarantees instant offline entry at zero cost while supporting flexible natural phrasing when online.
