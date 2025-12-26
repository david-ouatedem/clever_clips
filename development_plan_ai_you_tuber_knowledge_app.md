# Development Plan – AI YouTuber Knowledge App

---

## project description
This project is a web application that transforms long-form YouTube content into a queryable knowledge experience by creating an AI assistant grounded exclusively in a creator’s own videos. Instead of passively rewatching hours of content or forgetting key lessons, users select up to 50 videos from a YouTuber’s channel, which are then ingested, transcribed, structured, and indexed to form a reliable knowledge base. The AI can answer questions, explain concepts, and recall viewpoints strictly based on what the creator has actually said, with the ability to reference the original videos for transparency and trust. The result is a practical way to retain, revisit, and interact with the ideas of trusted YouTubers as if their entire body of work were a searchable, conversational resource.

## 1. Product Scope (MVP Reminder)

**Goal:**
Allow a user to create an AI assistant based on **up to 50 selected YouTube videos** from a single channel and ask questions answered strictly from those videos.

**Explicit non-goals (MVP):**
- No fine-tuning
- No voice or avatar
- No auto-sync of new videos
- No creator monetization

---

## 2. Recommended Tech Stack

### Frontend
- **Framework:** Next.js (App Router)
- **Language:** TypeScript
- **UI:** Tailwind CSS
- **State / Data Fetching:** React Server Components + TanStack Query
- **Auth (optional MVP):** Clerk or NextAuth

**Why:**
- Fast iteration
- SEO-ready
- Clean separation between server actions and UI

---

### Backend
- **API Style:** REST (simple, explicit for MVP)
- **Runtime:** Node.js
- **Framework:** NestJS or lightweight Express/Fastify
- **Background Jobs:** BullMQ (Redis-backed)

**Why:**
- Strong async job handling
- Clear structure for ingestion pipelines

---

### AI / Data Layer

- **LLM:** OpenAI GPT-4.1 / GPT-4o-mini (cost-efficient)
- **Embeddings:** OpenAI text-embedding-3-large
- **Vector DB:** Qdrant (self-hosted or managed)
- **Speech-to-Text:** Whisper (only if captions missing)

---

### Infrastructure
- **Database:** PostgreSQL
- **ORM:** Prisma
- **Cache / Queue:** Redis
- **Hosting:**
  - Frontend: Vercel
  - Backend: Fly.io / Render
- **Storage:** S3-compatible (transcripts, logs)

---

## 3. High-Level System Architecture

User → Frontend → Backend API

Backend services:
- YouTube ingestion service
- Transcript processing service
- Embedding + indexing service
- Query + retrieval service

All heavy tasks handled asynchronously.

---

## 4. Data Model (MVP)

### User
- id
- email
- plan

### Channel
- id
- user_id
- youtube_channel_id
- title

### Video
- id
- channel_id
- youtube_video_id
- title
- duration
- published_at
- status (pending | processing | indexed | failed)

### TranscriptChunk
- id
- video_id
- text
- embedding_id
- start_time
- end_time

---

## 5. Feature Development Phases

---

### Phase 1 – Foundation (Week 1)

**Backend**
- Project setup
- Database schema (Prisma)
- User auth (basic)
- YouTube Data API integration

**Frontend**
- Channel URL input page
- Channel metadata display

---

### Phase 2 – Video Selection UI (Week 2)

**Frontend**
- Video list with:
  - Title
  - Duration
  - Publish date
- Filters:
  - Sort by views / date
  - Exclude Shorts
- Selection logic (max 50)

**Backend**
- Save selected video IDs
- Validation rules

---

### Phase 3 – Ingestion Pipeline (Week 3)

**Backend Jobs**
- Fetch captions
- Whisper fallback (optional)
- Transcript cleaning
- Chunking logic
- Embedding generation
- Vector DB indexing

**Status Tracking**
- Per-video ingestion state
- Error handling + retries

---

### Phase 4 – AI Query System (Week 4)

**Backend**
- Question embedding
- Vector search (top-k chunks)
- Prompt assembly with constraints
- Answer generation

**Prompt Rules**
- Answer only from provided context
- Admit lack of knowledge
- Preserve creator tone

---

### Phase 5 – Chat UI (Week 5)

**Frontend**
- Chat interface
- Loading + streaming responses
- Optional source citations (video + timestamp)

**UX Focus**
- Trust
- Clarity
- Speed

---

### Phase 6 – Polish & Guardrails (Week 6)

- Rate limiting
- Cost monitoring
- Logging & observability
- Empty-state handling
- Basic analytics

---

## 6. Prompt Design (MVP Contract)

**System Prompt Includes:**
- Persona grounding
- Strict source usage
- Refusal on missing data

**Why This Matters:**
This is your primary defense against hallucinations.

---

## 7. Cost Control Strategies

- Hard cap on videos (50)
- Hard cap on chunks per video
- Query rate limits per user
- No background auto-updates

---

## 8. Security & Compliance (MVP Level)

- Do not expose raw transcripts
- Attribute all answers
- Respect YouTube ToS
- Allow channel removal

---

## 9. Success Criteria for MVP

- User can get accurate answers
- Answers cite correct videos
- Users reuse the same knowledge base
- Costs remain predictable

---

## 10. Post-MVP Expansion Hooks

- Multiple creators per user
- Creator opt-in dashboards
- Timeline-based querying
- Team plans

---

**This plan is intentionally conservative.**
If the MVP works, scaling becomes a product problem—not a technical one.

