# Anti-Cheat Adaptive Grading System

A production-ready AI-powered automated assignment grading system with real-time behavioral anti-cheat detection.

## Tech Stack

**Frontend**: React 18 + TypeScript + Vite + Tailwind CSS + shadcn/ui + React Query + Zustand  
**Backend**: Node.js + Express + TypeScript  
**Database**: Supabase (PostgreSQL + Auth + Realtime + Storage)  
**AI**: OpenAI API (viva generation + semantic embeddings)  
**Cache**: Redis (behavior session data)

## Core Features

- 🧠 **Behavioral Tracking** — Keystroke dynamics, paste events, tab switches, idle time  
- 🔍 **Authorship Fingerprinting** — Sentence patterns, vocabulary richness, code style metrics  
- 🌳 **AST Structural Comparison** — Variable-name-agnostic code structure hashing  
- ⚡ **Risk Scoring Engine** — Weighted formula across 4 dimensions  
- 🎤 **Adaptive Viva Generation** — Auto-triggered OpenAI viva + follow-up problems  
- 📊 **Instructor Dashboard** — Risk heatmap, suspicion logs, style deviation charts  
- 👨‍🎓 **Student Dashboard** — Assignment list, submission history, viva status

## Quick Start

### Prerequisites
- Node.js 18+
- Supabase account
- OpenAI API key
- Redis (optional, for behavior caching)

### 1. Setup Supabase
Run `supabase/migrations/001_initial_schema.sql` in your Supabase SQL editor.

### 2. Backend
```bash
cd server
cp .env.example .env
# Fill in your Supabase URL, service key, and OpenAI key
npm install
npm run dev
```

### 3. Frontend
```bash
cd client
cp .env.example .env
# Fill in your Supabase URL and anon key
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Project Structure

```
project/
├── client/                    # React + Vite frontend
│   └── src/
│       ├── pages/             # Route-level pages
│       ├── components/        # Reusable UI components
│       ├── hooks/             # Custom React hooks
│       ├── store/             # Zustand state stores
│       ├── services/          # API service functions
│       └── lib/               # Supabase client, utils
├── server/                    # Node.js + Express backend
│   └── src/
│       ├── modules/           # Feature modules (assignments, submissions, viva, etc.)
│       ├── utils/             # AST parser, embeddings, scorer
│       ├── middleware/        # Auth, role check
│       └── lib/               # Supabase client
└── supabase/
    └── migrations/            # SQL schema files
```

## Risk Score Formula

```
risk_score = 
  behavior_score      × 0.3  +
  fingerprint_deviation × 0.3 +
  pattern_similarity  × 0.3  +
  rapid_completion    × 0.1
```

If `risk_score > threshold (default 0.65)`:
1. Status → `viva_required`
2. OpenAI generates 3 targeted viva questions
3. Follow-up problem generated
4. Grade locked until viva complete
5. Student notified in real-time

## Environment Variables

See `.env.example` files in `client/` and `server/` directories.
