# BahiBol — Voice-First Udhaar Ledger

BahiBol is a voice-first credit (*udhaar*) ledger built for Indian kirana shopkeepers, vegetable sellers, and small medical and hardware shops. It combines a ChatGPT-style conversation history sidebar, a WhatsApp-style voice Munshi assistant, and a live global credit ledger backed by browser **IndexedDB (Dexie)**.

## Key Features

- **One-Tap Continuous Listening**: Single tap (or Spacebar) toggles continuous Web Speech recognition (`hi-IN`, `en-IN`, `mr-IN`, `ta-IN`, `bn-IN`, `gu-IN`) with silent auto-restart, 8-second watchdog, 3-minute auto-sleep, echo guard, and optional Earphone Mode barge-in.
- **IndexedDB Persistence (Dexie)**: Stores `customers`, `transactions`, `chats`, `messages`, and `settings` locally in IndexedDB — no `localStorage`, no external database required.
- **15 Seeded Indian Customers & History**: Preloaded with 15 customers with Hindi & Hinglish aliases (e.g., *Ramesh Sharma*, *Suresh Sharma*, *Geeta Devi*, *Mohan Lal*, *Fatima Bi*, *Rajesh Verma*, *Sunil Verma*, *Vinod Gupta*, *Shanti Devi*, etc.) and multi-day historical transactions.
- **Strong Indian Name Matching**: Transliterates Devanagari to Roman, strips honorifics (*ji*, *bhai*, *sahab*, *aunty*, *uncle*, *bahen*, *aapa*), applies phonetic normalization (`v`/`w`, `sh`/`s`, `aa`/`a`) + Levenshtein distance, disambiguates shared surnames once and saves the chosen alias, and creates unknown customers by voice.
- **ChatGPT-Style Chat History**: Left sidebar (slide-in drawer on mobile) with **New chat**, Today / Yesterday / Earlier grouping, search, inline rename, delete, and automatic chat titling. Starting a new chat clears only the conversation while the ledger remains global.
- **Cross-Chat Memory**: Every Gemini call receives customer balances, the last 20 global transactions, and the last 10 turns of the active chat so BahiBol answers *"Ramesh ne pichli baar kitna diya tha?"*, *"Is hafte kisne paisa diya?"*, and *"Kal maine kya likha tha?"* (with full offline rule support too).
- **Customer Detail Timeline & CSV Export**: Tap any customer to inspect their full transaction timeline and export their khata (or the full ledger) as CSV.
- **Quick Mode, High-Amount Readback & Safe Reset**: Entries ≤ ₹500 save immediately in Quick Mode; amounts > ₹500 show Tick/Cross confirmation; amounts > ₹2,000 are read back in full Indian words; Reset Khata requires spoken or tapped confirmation.
- **Offline Ready & Zero Hardcoded Keys**: Runs completely offline with local rule parsing and browser `speechSynthesis` when `GEMINI_API_KEY` is not set.

## Run with Docker (One Command)

```bash
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). No `.env` file is required — without `GEMINI_API_KEY`, BahiBol runs in offline mode automatically.

To enable Gemini Flash-Lite NLU:

```bash
GEMINI_API_KEY=your_key_here docker compose up --build
```

## Run Locally

```bash
npm install
npm run dev
```
