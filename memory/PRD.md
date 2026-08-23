# Dukandar Ad Maker – AI Fashion Studio

A React Native (Expo) mobile app for Indian offline clothing shopkeepers. Upload a photo of a product (shirt/kurta/jeans/saree), and get a professional AI model wearing that exact cloth with shop details, ready to share on WhatsApp Status and Instagram.

## Core Features
- **Photo Upload** (Camera + Gallery via `expo-image-picker`) → stored on Emergent Object Storage.
- **AI Model Generation** using Gemini 3.1 Flash Image (Nano Banana) via Emergent LLM key — generates a photorealistic Indian model wearing the exact uploaded garment.
- **Product Details Form** (Hindi/Hinglish): Category (Shirt/Jeans/Kurta/Saree etc.), Fabric (Cotton/Denim/Silk/Khadi etc.), Multi-select Sizes (S/M/L/XL/28-44/Free Size), Tagline, Price.
- **Voice Command (Hindi)** with `expo-audio` recording → OpenAI Whisper transcription to fill tagline.
- **Voiceover Playback** (Hindi/Urdu/English) using OpenAI TTS (tts-1). Note: TTS voices carry an English accent for non-English languages – provider ceiling.
- **My Ads gallery** with WhatsApp Share (native Share API).
- **Subscription plan** ₹2000/month Starter — 100 ads/month. Free trial: 3 ads. Razorpay integration is **MOCKED** for MVP (needs live keys).
- **Multi-language voiceover setting** in Profile.

## Tech Stack
- **Frontend:** Expo SDK 54, expo-router (tabs), expo-image-picker, expo-audio, react-native-safe-area-context, LinearGradient, expo-image.
- **Backend:** FastAPI + Motor + MongoDB; `emergentintegrations` (LlmChat, OpenAITextToSpeech), openai==1.99.9 for Whisper.
- **Storage:** Emergent Managed Object Storage (`/objstore/api/v1/storage`) via `EMERGENT_LLM_KEY`.
- **Auth:** phone-based (no OTP for MVP) with JWT (90-day expiry), stored via `@/src/utils/storage`'s `secureSet`.

## API Endpoints
- `POST /api/auth/register` — {name, phone, shop_name} → {token, user}
- `POST /api/auth/login` — {phone} → {token, user}
- `GET /api/me` — current user + entitlement
- `PUT /api/me` — update name/shop_name/voiceover_lang
- `POST /api/upload` (multipart) — returns storage path
- `GET /api/files/{path}?token=…` — auth-gated file serving
- `POST /api/ads/generate` — nano-banana AI generation + quota decrement
- `GET /api/ads` — list ads
- `DELETE /api/ads/{id}`
- `POST /api/transcribe` (multipart audio + language)
- `POST /api/tts` — {text, language} → {path, token}
- `GET /api/subscription`
- `POST /api/subscription/mock-subscribe` — activates Starter plan (MOCK)

## Design
Warm festive Indian palette (saffron `#E85D04`, deep red `#9D0208`, marigold `#FFBA08`, cream `#FAFAF5`). Chunky touch targets, Hinglish labels, sticky bottom CTA on Home.

## Not Yet Built (Deferred)
- Video ad with lip-synced Indian model (Sora 2) — flagged as heavy/slow; MVP uses static image + voiceover.
- Live Razorpay checkout — awaiting user's Razorpay live keys.
