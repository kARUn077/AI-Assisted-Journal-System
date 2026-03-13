# Architecture Notes

## Overview

The system has three layers:

1. API layer (Express) handles requests, validation, and response shaping.
2. Persistence layer (SQLite) stores entries and analysis data.
3. LLM integration layer (OpenRouter) generates structured emotion insights.

## Data Model

### `journal_entries`
- `id`
- `user_id`
- `ambience`
- `text`
- `created_at`

### `analysis_cache`
- `id`
- `text_hash` (sha256, unique)
- `emotion`
- `keywords_json`
- `summary`
- `created_at`

### `entry_analysis`
- `entry_id` (unique)
- `analysis_cache_id`
- `created_at`

This split lets us reuse analysis for repeated text and still map analysis to entry records.

## How This Scales To 100k Users

1. Move from SQLite to managed PostgreSQL (better concurrent writes and indexing).
2. Keep API stateless and run multiple instances behind a load balancer.
3. Push analysis into a queue (worker-based async processing) so API stays responsive.
4. Add Redis for hot caching and per-user insight pre-aggregation.
5. Add observability: latency metrics, queue depth, error rates, token usage.

## How To Reduce LLM Cost

1. Use short prompts and strict JSON output constraints.
2. Analyze only new/changed entries, not on every fetch.
3. Reuse cached analysis by text hash (already implemented).
4. Batch low-priority analysis jobs during off-peak windows.
5. Route simple cases to lower-cost or local models first.

## How To Cache Repeated Analysis

1. Normalize text (`trim + lowercase`).
2. Generate `sha256` hash.
3. Check `analysis_cache` by hash before calling LLM.
4. On hit, return cached response.
5. On miss, call LLM and insert into cache.

Current implementation does all five steps in the analyze endpoint.

## How To Protect Sensitive Journal Data

1. Encrypt data at rest (DB-level encryption or encrypted volumes).
2. Encrypt data in transit (HTTPS everywhere).
3. Add auth + per-user authorization for all user-scoped routes.
4. Mask sensitive content in logs and avoid storing full payload logs.
5. Add retention/deletion controls and audit trails for compliance.

## Tradeoffs In This Assignment Version

- SQLite keeps setup fast and simple for evaluation.
- Analyze runs inline (synchronous) for straightforward behavior.
- Frontend is intentionally minimal, focused on feature completeness.
