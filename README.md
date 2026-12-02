# MedPrep

An AI study app for Nigerian medical students preparing for their professional exams.

<img src="docs/screenshot.png" alt="The MedPrep learning path on a phone" width="320">

Nigerian medical exams test every subject three ways: a written paper, a practical and a spoken viva. Most study apps only train the written part. MedPrep trains all three. It turns the medical curriculum and a student's own lecture slides into lessons, practice questions, patient cases and vivas.

## How the AI works

```mermaid
flowchart LR
  A[Curriculum topics and objectives] --> M[Model call]
  B[Student's lecture slides<br/>PDF, photo or Office file] --> M
  C[Spoken viva answers] --> T[Transcription] --> M
  G[Spending guard<br/>checks limits first] --> M
  M --> K{Checker<br/>right shape?<br/>real topic?<br/>refused?}
  K -- passes --> L[Lessons]
  K -- passes --> Q[Practice questions]
  K -- passes --> P[Patient cases]
  K -- passes --> V[Viva examiner turns]
  K -- fails --> X[Rejected with a clear error]
  L --> F[Students can report a wrong card or question]
  Q --> F
```

Every model call goes through one function. It checks the spending limits before the call. After the call it checks the answer before anything is saved or shown.

## Start here

If you only read three files, read these:

1. **[src/lib/ai/client.ts](src/lib/ai/client.ts)** is the AI output checker. Every model call goes through it. An answer that is refused or broken or does not match its expected shape is rejected.
2. **[src/lib/ai/viva.ts](src/lib/ai/viva.ts)** is the viva examiner. It listens to each spoken answer and decides whether to push deeper or move on, then gives a final judgement like a real examiner.
3. **[src/lib/ai/budget.ts](src/lib/ai/budget.ts)** is the spending guard. It holds every call to daily and per-minute limits for each account and network address and for the whole app.

## Stack

- Next.js and React with TypeScript
- Tailwind CSS
- PostgreSQL with Drizzle
- Gemini for text, vision and speech
- Cloudflare R2 for stored uploads
- Vercel for hosting

## Run it locally

You need Node.js 20 or newer and a Postgres database.

1. Install the packages.

   ```bash
   npm install
   ```

2. Start a local database with Docker. You can also use a free Neon database instead.

   ```bash
   docker compose up -d
   ```

3. Copy the example settings file and fill it in. It lists every setting with a short note. You need a database address and a Gemini API key at the least.

   ```bash
   cp .env.example .env.local
   ```

4. Create the tables and load the curriculum.

   ```bash
   npm run db:push
   npm run seed
   ```

5. Start the app and open http://localhost:3000.

   ```bash
   npm run dev
   ```

There is no sign-up. Each device gets its own fresh account the first time it opens the app.

## Licence

All rights reserved. You are welcome to read the code. Please do not copy or reuse it without asking.
