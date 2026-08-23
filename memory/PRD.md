# Dukandar Ad Maker – AI Studio for Every Business

React Native (Expo) mobile app for Indian retail shopkeepers. Upload product photo(s) → AI generates a professional advertisement image — for Fashion, Jewelry, Restaurant, Book Store or any other business.

## Core Features
- **5 Business Types with dynamic forms:**
  - **Fashion** — category, fabric, colour, multi-select sizes
  - **Jewelry** — category, metal, purity, weight, occasion
  - **Restaurant / Café** — dish name, cuisine, veg/non-veg, offer
  - **Book Store** — book name, author, language, condition
  - **General / Other Store** — product name, description
- **Multi-image upload** (up to 5 photos per ad) via `expo-image-picker` (camera + gallery). Horizontal thumbnail row with per-tile upload status and remove button. First image is the AI reference; rest stored with the ad.
- **AI Model / Product Generation** via Gemini 3.1 Flash Image (Nano Banana). Per-business tailored prompts (Indian model wearing garment/jewelry, appetizing food photography, aesthetic book display, premium product shot).
- **Voice Command (Hindi/Urdu/English)** — tap-to-toggle mic button (fixed press-in/press-out issue). Uses OpenAI Whisper via `OpenAISpeechToText` from `emergentintegrations`. Auto-appends to tagline.
- **Voiceover Playback** on the result screen via OpenAI TTS (tts-1). Emergent-key backed.
- **My Ads gallery** with WhatsApp share.
- **Subscription plan** ₹2000/month Starter (100 ads/month, mocked Razorpay). Free trial: 3 ads.
- **In-app Toast** for user-facing errors (no more silent fails).

## Design
- Modern **Instagram-esque gradient** hero (indigo `#6366F1` → purple `#A855F7` → pink `#EC4899`).
- Amber `#F59E0B` and emerald `#10B981` accents.
- Slate neutrals (`#F8FAFC` bg, `#0F172A` text). Premium SaaS feel.

## Tech Stack
- **Frontend:** Expo SDK 54, expo-router (tabs), expo-image-picker, expo-audio, expo-image, LinearGradient, react-native-safe-area-context.
- **Backend:** FastAPI + Motor + MongoDB. `emergentintegrations` for LlmChat/Nano Banana, OpenAITextToSpeech, OpenAISpeechToText.
- **Storage:** Emergent Managed Object Storage (`/objstore/api/v1/storage`).
- **Auth:** phone-based (no OTP) with JWT (90-day) stored via `@/src/utils/storage`'s `secureSet`.

## API Endpoints
- `POST /api/auth/register` — {name, phone, shop_name, business_type} → {token, user}
- `POST /api/auth/login` — {phone} → {token, user}
- `GET /api/me` — user + entitlement
- `PUT /api/me` — update name/shop_name/voiceover_lang/business_type
- `POST /api/upload` (multipart) — returns storage path
- `GET /api/files/{path}?token=…` — auth-gated file serving
- `POST /api/ads/generate` — accepts {product_image_paths: [], business_type, category, details: {}, sizes, tagline, price, voiceover_lang}
- `GET /api/ads`, `DELETE /api/ads/{id}`
- `POST /api/transcribe` — Whisper (OpenAISpeechToText)
- `POST /api/tts` — OpenAI TTS
- `GET /api/subscription`, `POST /api/subscription/mock-subscribe`

## Not Yet Built (Deferred)
- Live Razorpay checkout (awaiting user's live keys)
- AI Video Ads with Indian model speaking (Sora 2)
- WhatsApp/Instagram/FB ready overlay templates (3 style variants per ad)
