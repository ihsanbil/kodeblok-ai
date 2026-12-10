# ADR-0002: Supabase for accounts, database and storage

- Status: Accepted (approved by the product owner 2026-12-09)
- Date: 2026-12-09

## Context
The PRD needs teacher & student accounts (students without email), classes, assignments, grading and cloud project
storage, on a small budget with one developer.

## Options considered
1. **Supabase** (Postgres + Auth + Storage + Edge Functions, RLS).
2. Firebase (Firestore + Auth + Storage).
3. Our own server (e.g. Node/Express + Postgres) on a VPS.

## Decision
Choose **Supabase**: relational Postgres fits class/assignment/grade data; RLS enforces access rules in the database,
so client bugs don't leak student data; there is a free tier to start; it runs locally (`supabase start`); data can
be moved because it is standard Postgres. The owner already has Supabase access.

## Consequences
- Every table needs RLS + RLS tests; no table without a policy.
- Student login without email needs a dedicated Edge Function (see ARCHITECTURE §6.3) and a security review.
- The app stays local-first: without a connection the editor works; Supabase is only for accounts & sync.
- Choose the nearest region (Singapore) for latency; state the data location in the privacy policy.
