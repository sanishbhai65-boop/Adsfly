# Dukandar Ad Maker – AI Studio for Every Business

React Native (Expo) mobile app for Indian retail shopkeepers. Upload product photo(s) → AI generates a professional ad image → optionally generate a TV-commercial-style AI video with a speaking Indian model.

## Core Features
- **5 Business Types** with dynamic per-type detail forms:
  - Fashion (category, fabric, colour, sizes)
  - Jewelry (metal, purity, weight, occasion)
  - Restaurant / Café (dish name, cuisine, veg/non-veg, offer)
  - Book Store (book name, author, language, condition)
  - General / Other (product name, description)
- **Multi-image upload** (up to 5 photos per ad, first is AI reference).
- **AI Model Image Generation** via Gemini 3.1 Flash Image (Nano Banana).
- **🎬 AI Video Ads (Sora 2)** — On-demand TV-commercial-style, 4-second portrait (720×1280) video. Business-type-tailored prompts (fashion = model walking + smiling, jewelry = elegant model with piece, food = cinematic dish pan, book = warm reading scene, general = luxury product rotate). Indian model speaks the tagline in Hindi/Urdu/English. Async job pattern with polling.
- **3 Overlay Templates** on the ad result screen (live preview + switcher):
  - **Modern Minimal** — clean gradient text
  - **Bold Festive** — shop badge + circular price sticker + gradient bottom banner
  - **Elegant Premium** — film-poster style with italic tagline + gold price
- **Voice Command (Hindi/Urdu/English)** — tap-to-toggle mic → Whisper transcription → auto-fill tagline.
- **Voiceover** via OpenAI TTS.
- **My Ads gallery** with WhatsApp share; video-enabled ads show a pink "VIDEO" badge.
- **Subscription** ₹2000/month Starter (100 ads, mocked Razorpay). Free trial: 3 ads.

## Design
- Modern Instagram-esque gradient (Indigo `#6366F1` → Purple `#A855F7` → Pink `#EC4899`).
- Amber + Emerald accents.
- Slate neutrals (`#F8FAFC` bg, `#0F172A` text).

## Tech Stack
- **Frontend:** Expo SDK 54, expo-router, expo-image-picker, expo-audio, expo-video, expo-image.
- **Backend:** FastAPI + Motor + MongoDB. `emergentintegrations` for LlmChat/Nano Banana, OpenAITextToSpeech, OpenAISpeechToText. **Direct HTTP call** to Sora 2 (`/llm/openai/v1/videos`) using `input_reference` multipart field (bypasses stale wrapper).
- **Storage:** Emergent Managed Object Storage.
- **Auth:** phone-based JWT (90-day).

## API Endpoints (new + updated)
- `POST /api/ads/{ad_id}/video` → starts Sora 2 job, returns `{job: {id, status}}` immediately. Dedupes concurrent requests. If ad already has video → returns completed job.
- `GET /api/video-jobs/{job_id}` → job status (`queued`|`generating`|`completed`|`failed`). Adds `token` when completed.
- `GET /api/ads` → now includes `video_path` when a completed video exists.
- All previous endpoints unchanged.

## Testing
- Iteration 3: 47 tests passing (14 new video tests). Sora 2 verified with 1 real end-to-end run.

## Deferred / Future
- **Live Razorpay** — awaiting user's live keys.
- **Video WhatsApp sticker export** — save to gallery + native share sheet with autoplay.
- **Multi-language UI** (whole app in Hindi/Urdu/English).
