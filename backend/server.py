import os
import io
import uuid
import base64
import hashlib
import logging
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import Optional, List

from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form, Response, Request
from fastapi.responses import StreamingResponse
from fastapi.concurrency import run_in_threadpool
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from dotenv import load_dotenv
import jwt as pyjwt
import requests

# Emergent integrations
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent
from emergentintegrations.llm.openai import OpenAITextToSpeech, OpenAISpeechToText
import tempfile
import asyncio

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

MONGO_URL = os.environ['MONGO_URL']
DB_NAME = os.environ['DB_NAME']
EMERGENT_LLM_KEY = os.environ['EMERGENT_LLM_KEY']
JWT_SECRET = os.environ['JWT_SECRET']

# Storage config
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
APP_NAME = "dukandar-ad-maker"
_storage_key: Optional[str] = None

# MongoDB
client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

# App
app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ------------------ Storage helpers ------------------

def init_storage() -> str:
    global _storage_key
    if _storage_key:
        return _storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_LLM_KEY}, timeout=30)
    resp.raise_for_status()
    _storage_key = resp.json()["storage_key"]
    return _storage_key

def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    resp = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data,
        timeout=120,
    )
    if resp.status_code == 503:
        # reset stale key
        global _storage_key
        _storage_key = None
        key = init_storage()
        resp = requests.put(
            f"{STORAGE_URL}/objects/{path}",
            headers={"X-Storage-Key": key, "Content-Type": content_type},
            data=data,
            timeout=120,
        )
    resp.raise_for_status()
    return resp.json()

def get_object(path: str) -> tuple[bytes, str]:
    key = init_storage()
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")

@app.on_event("startup")
async def _startup():
    try:
        await run_in_threadpool(init_storage)
        logger.info("Object storage initialized")
    except Exception as e:
        logger.error(f"Storage init failed: {e}")

# ------------------ Auth ------------------

def now_utc():
    return datetime.now(timezone.utc)

def create_jwt(user_id: str) -> str:
    return pyjwt.encode(
        {"sub": user_id, "iat": int(now_utc().timestamp()), "exp": int((now_utc() + timedelta(days=90)).timestamp())},
        JWT_SECRET, algorithm="HS256",
    )

def decode_jwt(token: str) -> str:
    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        return payload["sub"]
    except Exception:
        raise HTTPException(401, "Invalid or expired token")

async def get_current_user(request: Request) -> dict:
    auth = request.headers.get("authorization") or request.headers.get("Authorization")
    if not auth or not auth.lower().startswith("bearer "):
        raise HTTPException(401, "Missing bearer token")
    user_id = decode_jwt(auth.split(" ", 1)[1].strip())
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user

async def get_current_user_optional(request: Request) -> Optional[dict]:
    try:
        return await get_current_user(request)
    except Exception:
        return None

# ------------------ Models ------------------

class RegisterBody(BaseModel):
    name: str
    phone: str
    shop_name: str
    business_type: str = "fashion"  # fashion | jewelry | restaurant | bookstore | general

class LoginBody(BaseModel):
    phone: str

class AdCreateBody(BaseModel):
    product_image_paths: List[str] = Field(default_factory=list)  # up to 5
    product_image_path: Optional[str] = None  # legacy
    business_type: str = "fashion"
    category: str
    details: dict = Field(default_factory=dict)  # per-business fields (fabric, metal, cuisine etc)
    sizes: List[str] = Field(default_factory=list)  # fashion only
    tagline: Optional[str] = None
    price: Optional[str] = None
    voiceover_lang: str = "hindi"

class TTSBody(BaseModel):
    text: str
    language: str = "hindi"  # hindi | urdu | english
    voice: str = "nova"

# ------------------ Auth endpoints ------------------

@api_router.post("/auth/register")
async def register(body: RegisterBody):
    existing = await db.users.find_one({"phone": body.phone}, {"_id": 0})
    if existing:
        # login flow
        token = create_jwt(existing["id"])
        return {"token": token, "user": existing}
    user = {
        "id": str(uuid.uuid4()),
        "name": body.name.strip(),
        "phone": body.phone.strip(),
        "shop_name": body.shop_name.strip(),
        "business_type": body.business_type or "fashion",
        "voiceover_lang": "hindi",
        "created_at": now_utc().isoformat(),
    }
    await db.users.insert_one(user.copy())
    # seed subscription entitlement (free trial: 3 ads)
    await db.entitlements.insert_one({
        "user_id": user["id"],
        "plan": "trial",
        "status": "active",
        "ads_limit": 3,
        "ads_used": 0,
        "period_started_at": now_utc().isoformat(),
    })
    token = create_jwt(user["id"])
    return {"token": token, "user": user}

@api_router.post("/auth/login")
async def login(body: LoginBody):
    user = await db.users.find_one({"phone": body.phone.strip()}, {"_id": 0})
    if not user:
        raise HTTPException(404, "Shopkeeper not found. Please register.")
    token = create_jwt(user["id"])
    return {"token": token, "user": user}

@api_router.get("/me")
async def me(user: dict = Depends(get_current_user)):
    ent = await db.entitlements.find_one({"user_id": user["id"]}, {"_id": 0})
    return {"user": user, "entitlement": ent}

@api_router.put("/me")
async def update_me(body: dict, user: dict = Depends(get_current_user)):
    allowed = {k: v for k, v in body.items() if k in {"name", "shop_name", "voiceover_lang", "business_type"}}
    if not allowed:
        return {"user": user}
    await db.users.update_one({"id": user["id"]}, {"$set": allowed})
    updated = await db.users.find_one({"id": user["id"]}, {"_id": 0})
    return {"user": updated}

# ------------------ Upload ------------------

@api_router.post("/upload")
async def upload(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    data = await file.read()
    if not data:
        raise HTTPException(400, "Empty file")
    if len(data) > 12 * 1024 * 1024:
        raise HTTPException(413, "File too large (max 12MB)")
    ct = file.content_type or "application/octet-stream"
    ext = "jpg"
    if "png" in ct: ext = "png"
    elif "webp" in ct: ext = "webp"
    elif "jpeg" in ct or "jpg" in ct: ext = "jpg"
    path = f"{APP_NAME}/uploads/{user['id']}/{uuid.uuid4()}.{ext}"
    result = await run_in_threadpool(put_object, path, data, ct)
    await db.uploads.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "path": result["path"],
        "size": result.get("size", len(data)),
        "content_type": ct,
        "created_at": now_utc().isoformat(),
    })
    return {"path": result["path"], "size": len(data)}

def _file_token(path: str) -> str:
    return hashlib.sha256(f"{path}|{JWT_SECRET}".encode()).hexdigest()[:32]

@api_router.get("/files/{path:path}")
async def get_file(path: str, request: Request, token: Optional[str] = None):
    # Verify: either bearer auth OR short signed token in query
    expected = _file_token(path)
    if token != expected:
        try:
            await get_current_user(request)
        except HTTPException:
            raise HTTPException(401, "Unauthorized")
    data, ct = await run_in_threadpool(get_object, path)
    return Response(content=data, media_type=ct, headers={"Cache-Control": "public, max-age=86400"})

@api_router.get("/file-token")
async def file_token(path: str, user: dict = Depends(get_current_user)):
    return {"token": _file_token(path)}

# ------------------ Ad generation ------------------

def _build_prompt(business_type: str, category: str, details: dict, sizes: List[str], tagline: Optional[str], shop_name: str, price: Optional[str]) -> tuple[str, str]:
    """Return (system_message, prompt) for the given business type."""
    bt = (business_type or "fashion").lower()
    if bt == "jewelry":
        metal = details.get("metal", "")
        purity = details.get("purity", "")
        weight = details.get("weight", "")
        occasion = details.get("occasion", "")
        detail_str = ", ".join([x for x in [metal, purity, f"{weight}g" if weight else "", occasion] if x])
        sys_msg = "You are a professional luxury jewelry advertisement photographer AI."
        prompt = (
            f"Use the EXACT jewelry piece from the reference image (a {category}{', ' + detail_str if detail_str else ''}) "
            f"and create a photorealistic, luxury jewelry advertisement photo featuring an attractive Indian model elegantly wearing "
            f"or showcasing this EXACT same piece. Preserve the exact design, color, gems, engraving, and finish of the jewelry with no alterations. "
            f"The model should be young Indian (age 22-30), warm skin tone, elegant makeup, styled hair, wearing a complementary outfit "
            f"(saree/lehenga/gown as suitable for the piece). Studio lighting, dark velvet or soft cream background with subtle bokeh. "
            f"Close-up or medium shot emphasizing the jewelry. Do NOT add any text, watermark, logo, or shop name in the image. "
            f"Style: luxury magazine, high-end catalog photography, sharp focus, premium look."
        )
        return sys_msg, prompt
    if bt == "restaurant":
        dish = details.get("dish_name", category)
        cuisine = details.get("cuisine", "")
        veg = details.get("veg_type", "")
        offer = details.get("offer", "")
        sys_msg = "You are a professional food photographer AI."
        prompt = (
            f"Recreate the EXACT dish from the reference image ({dish}{', ' + cuisine + ' cuisine' if cuisine else ''}"
            f"{', ' + veg if veg else ''}) as a mouth-watering, appetizing professional food photograph. "
            f"Preserve the exact ingredients, colors, plating, garnish and presentation shown in the reference. "
            f"Overhead or 45-degree angled shot on a beautifully styled table with authentic Indian props "
            f"(brass thali, banana leaf, wooden board, or elegant ceramic plate as suitable). "
            f"Warm inviting natural window light, shallow depth of field, steam rising if hot. "
            f"Do NOT add any text, watermark, logo, or shop name in the image. "
            f"Style: Michelin-star restaurant menu photography, magazine-quality, hyper-realistic, appetizing."
        )
        return sys_msg, prompt
    if bt == "bookstore":
        book = details.get("book_name", category)
        author = details.get("author", "")
        lang = details.get("language", "")
        sys_msg = "You are a professional book cover product photographer AI."
        prompt = (
            f"Use the EXACT book from the reference image ({book}{' by ' + author if author else ''}"
            f"{', ' + lang if lang else ''}) and create an aesthetic, inviting product photograph of this SAME book. "
            f"Preserve the exact cover design, title, colors, and layout with no alterations. "
            f"Style it in a warm, cozy reading setting: wooden table, soft yellow reading lamp, cup of chai, "
            f"reading glasses, some blurred books in background. Warm ambient lighting, shallow depth of field. "
            f"Angled 3D view showing the cover clearly. Do NOT add any extra text, watermark, or shop name overlay. "
            f"Style: bookstore catalog photography, aesthetic, Instagram-worthy, warm mood."
        )
        return sys_msg, prompt
    if bt == "general":
        prod = details.get("product_name", category)
        desc = details.get("description", "")
        sys_msg = "You are a professional commercial product photographer AI."
        prompt = (
            f"Use the EXACT product from the reference image ({prod}{'. ' + desc if desc else ''}) "
            f"and create a premium commercial product photograph. Preserve the exact shape, color, and design with no alterations. "
            f"Clean, minimalist studio setup with soft even lighting, subtle shadow, gradient neutral background. "
            f"Sharp focus, high resolution. Do NOT add any text, watermark, or shop name in the image. "
            f"Style: e-commerce hero shot, Amazon/Flipkart catalog quality."
        )
        return sys_msg, prompt
    # Default: fashion
    fabric = details.get("fabric", "")
    sys_msg = "You are a professional fashion advertisement photographer AI."
    prompt = (
        f"Take the exact clothing item from the reference image (a {fabric + ' ' if fabric else ''}{category}) and create a photorealistic, "
        f"professional fashion advertisement photo of an attractive Indian model wearing this EXACT SAME clothing item. "
        f"Preserve the exact color, pattern, print, texture and design of the garment shown in the reference image with no alterations. "
        f"The model should be a young Indian person (age 22-30), warm skin tone, natural friendly smile, "
        f"standing in a well-lit modern studio with soft lighting and a clean pastel gradient background. "
        f"Full body shot, sharp focus, magazine-quality fashion photography, vibrant modern aesthetic. "
        f"Do NOT add any text, watermark, logo, price tag, or shop name in the image. "
        f"Composition should have space at the bottom for text overlay. Style: high resolution, DSLR quality, professional fashion catalog look."
    )
    return sys_msg, prompt

@api_router.post("/ads/generate")
async def generate_ad(body: AdCreateBody, user: dict = Depends(get_current_user)):
    # Check quota
    ent = await db.entitlements.find_one({"user_id": user["id"]})
    if not ent or ent.get("status") not in {"active", "authenticated"}:
        raise HTTPException(402, "No active subscription")
    if ent.get("ads_used", 0) >= ent.get("ads_limit", 0):
        raise HTTPException(429, "Monthly ad limit reached. Please upgrade your plan.")

    # Support both legacy single path and new list
    paths: List[str] = list(body.product_image_paths or [])
    if body.product_image_path and body.product_image_path not in paths:
        paths.insert(0, body.product_image_path)
    if not paths:
        raise HTTPException(400, "At least one product image is required")
    if len(paths) > 5:
        paths = paths[:5]

    # Load first image as primary reference for AI
    try:
        img_bytes, _ = await run_in_threadpool(get_object, paths[0])
    except Exception as e:
        raise HTTPException(400, f"Could not load product image: {e}")

    image_b64 = base64.b64encode(img_bytes).decode("utf-8")

    business_type = (body.business_type or user.get("business_type") or "fashion").lower()
    details = body.details or {}
    sys_msg, prompt = _build_prompt(business_type, body.category, details, body.sizes, body.tagline, user.get("shop_name", ""), body.price)

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"ad-{uuid.uuid4()}",
        system_message=sys_msg,
    ).with_model("gemini", "gemini-3.1-flash-image-preview").with_params(modalities=["image", "text"])

    msg = UserMessage(text=prompt, file_contents=[ImageContent(image_b64)])
    try:
        _text, images = await chat.send_message_multimodal_response(msg)
    except Exception as e:
        logger.error(f"Nano Banana failed: {e}")
        raise HTTPException(502, f"AI generation failed: {str(e)[:200]}")

    if not images:
        raise HTTPException(502, "AI did not return an image. Please try again.")

    gen_bytes = base64.b64decode(images[0]["data"])
    gen_ct = images[0].get("mime_type", "image/png")
    ext = "png" if "png" in gen_ct else "jpg"
    gen_path = f"{APP_NAME}/ads/{user['id']}/{uuid.uuid4()}.{ext}"
    await run_in_threadpool(put_object, gen_path, gen_bytes, gen_ct)

    ad = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "business_type": business_type,
        "product_image_paths": paths,
        "product_image_path": paths[0],  # legacy field
        "generated_image_path": gen_path,
        "category": body.category,
        "details": details,
        "fabric": details.get("fabric", ""),  # legacy convenience
        "sizes": body.sizes,
        "tagline": body.tagline or "",
        "price": body.price or "",
        "voiceover_lang": body.voiceover_lang,
        "shop_name": user.get("shop_name", ""),
        "created_at": now_utc().isoformat(),
    }
    await db.ads.insert_one(ad.copy())

    # Increment usage
    await db.entitlements.update_one({"user_id": user["id"]}, {"$inc": {"ads_used": 1}})
    new_ent = await db.entitlements.find_one({"user_id": user["id"]}, {"_id": 0})

    return {"ad": ad, "entitlement": new_ent}

@api_router.get("/ads")
async def list_ads(user: dict = Depends(get_current_user)):
    cursor = db.ads.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1)
    ads = await cursor.to_list(500)
    return {"ads": ads}

@api_router.delete("/ads/{ad_id}")
async def delete_ad(ad_id: str, user: dict = Depends(get_current_user)):
    res = await db.ads.delete_one({"id": ad_id, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(404, "Ad not found")
    return {"ok": True}

# ------------------ Voice: STT (Whisper) ------------------

_stt_client: Optional[OpenAISpeechToText] = None
def _get_stt():
    global _stt_client
    if _stt_client is None:
        _stt_client = OpenAISpeechToText(api_key=EMERGENT_LLM_KEY)
    return _stt_client

def _sync_transcribe(name: str, data: bytes, content_type: str, language: Optional[str]) -> str:
    fname = name if name and "." in name else "recording.m4a"
    ct = content_type or "audio/mp4"
    stt = _get_stt()
    resp = stt.transcribe(
        file=(fname, data, ct),
        model="whisper-1",
        language=language or None,
        response_format="json",
    )
    text = getattr(resp, "text", None)
    if text is None and isinstance(resp, dict):
        text = resp.get("text", "")
    return (text or "").strip()

@api_router.post("/transcribe")
async def transcribe(
    audio: UploadFile = File(...),
    language: Optional[str] = Form(None),
    user: dict = Depends(get_current_user),
):
    data = await audio.read()
    if not data:
        raise HTTPException(400, "Empty audio")
    if len(data) > 20 * 1024 * 1024:
        raise HTTPException(413, "Audio too large")
    lang_map = {"hindi": "hi", "urdu": "ur", "english": "en"}
    lang_code = lang_map.get((language or "").lower(), language)
    try:
        text = await run_in_threadpool(_sync_transcribe, audio.filename or "recording.m4a", data, audio.content_type or "audio/mp4", lang_code)
    except Exception as e:
        logger.error(f"Whisper failed: {e}")
        raise HTTPException(502, f"Transcription failed: {str(e)[:200]}")
    return {"text": text}

# ------------------ Voice: TTS ------------------

def _tts_natural_instructions(language: str) -> str:
    """Voice-style instructions for gpt-4o-mini-tts (like ElevenLabs style controls)."""
    lang = (language or "hindi").lower()
    if lang == "urdu":
        return (
            "Speak as a warm, cultured Indian/Pakistani TV anchor in soft Urdu. "
            "Slow, poetic pacing with gentle emphasis on key product words. "
            "Add subtle natural breathing between clauses and a light, inviting tone. "
            "Sound like a real premium clothing brand voiceover — never robotic. "
            "Include micro-pauses (about 300ms) after commas and 500ms after full stops."
        )
    if lang == "english":
        return (
            "Speak as a friendly, upbeat Indian TV commercial anchor in clear English with a "
            "subtle Indian accent. Confident, warm and inviting delivery with natural rhythm. "
            "Add slight breath before offer/price lines for a premium TV-ad feel. "
            "Emphasize product name and price. Micro-pauses at commas, 500ms at full stops. "
            "Sound completely human — no robotic monotone."
        )
    # Hindi / Hinglish default
    return (
        "Speak as a warm, cheerful young Indian TV commercial anchor speaking natural Hindi "
        "with occasional English words (Hinglish). Tone should be inviting, festive and "
        "genuinely excited — like a Manyavar or FabIndia TV ad. "
        "Add real human breathing between sentences, playful emphasis on 'sirf', 'aaj', "
        "and price/offer words. Slow slightly on the shop name and product name for premium feel. "
        "Insert micro-pauses (~300ms) at commas, ~600ms at full stops. Never sound robotic — "
        "sound like a real Bollywood-trained voiceover artist."
    )

def _tts_voice_for(language: str) -> str:
    lang = (language or "hindi").lower()
    # gpt-4o-mini-tts supports these voices; picks best for each language mood
    if lang == "urdu": return "shimmer"        # soft, expressive
    if lang == "english": return "sage"        # warm neutral premium
    return "coral"                             # warm feminine, best for Hindi

def _annotate_script_for_tts(text: str) -> str:
    """Insert natural pause markers that gpt-4o-mini-tts respects (via ellipsis/commas)."""
    t = (text or "").strip()
    if not t:
        return t
    # Turn double newlines into strong pauses, single line into medium pause
    t = t.replace("\n\n", "... ").replace("\n", ", ")
    # After sentence enders, add a light breath ellipsis if not already
    for punct in [". ", "! ", "? "]:
        t = t.replace(punct, punct.strip() + "... ")
    return t

def _tts_direct_openai(text: str, voice: str, instructions: str, model: str = "gpt-4o-mini-tts") -> Optional[bytes]:
    """Direct call to gpt-4o-mini-tts with `instructions` parameter (natural style control)."""
    base_url = (os.environ.get("INTEGRATION_PROXY_URL") or "https://integrations.emergentagent.com").rstrip("/") + "/llm/openai/v1"
    headers = {"Authorization": f"Bearer {EMERGENT_LLM_KEY}", "Content-Type": "application/json"}
    payload = {
        "model": model,
        "voice": voice,
        "input": text,
        "instructions": instructions,
        "response_format": "mp3",
    }
    r = requests.post(f"{base_url}/audio/speech", headers=headers, json=payload, timeout=90)
    if r.status_code >= 400:
        return None
    return r.content

_tts_client: Optional[OpenAITextToSpeech] = None
def _get_tts():
    global _tts_client
    if _tts_client is None:
        _tts_client = OpenAITextToSpeech(api_key=EMERGENT_LLM_KEY)
    return _tts_client

@api_router.post("/tts")
async def tts(body: TTSBody, user: dict = Depends(get_current_user)):
    text = (body.text or "").strip()
    if not text:
        raise HTTPException(400, "text is required")
    if len(text) > 4000:
        text = text[:4000]

    voice = _tts_voice_for(body.language)
    instructions = _tts_natural_instructions(body.language)
    annotated = _annotate_script_for_tts(text)

    # Try direct gpt-4o-mini-tts (has `instructions` param for natural style)
    audio_bytes = await run_in_threadpool(_tts_direct_openai, annotated, voice, instructions, "gpt-4o-mini-tts")

    if not audio_bytes:
        # Fallback to tts-1-hd via emergentintegrations wrapper (no instructions param)
        try:
            fallback_voice = voice if voice in {"alloy","ash","coral","echo","fable","nova","onyx","sage","shimmer"} else "coral"
            audio_bytes = await _get_tts().generate_speech(
                text=annotated, model="tts-1-hd", voice=fallback_voice, response_format="mp3", speed=0.95,
            )
        except Exception as e:
            logger.error(f"TTS fallback failed: {e}")
            raise HTTPException(502, f"Voiceover failed: {str(e)[:200]}")

    audio_path = f"{APP_NAME}/tts/{user['id']}/{uuid.uuid4()}.mp3"
    await run_in_threadpool(put_object, audio_path, audio_bytes, "audio/mpeg")
    return {"path": audio_path, "token": _file_token(audio_path)}

# ------------------ Video generation (Sora 2 – TV ad style, on-demand) ------------------

def _video_prompt_for(business_type: str, category: str, details: dict, tagline: str, price: str, shop: str, lang: str) -> str:
    """Build a premium TV-commercial style prompt (Manyavar / ZARA / FabIndia inspired)."""
    lang = (lang or "hindi").lower()
    if lang == "urdu":
        spoken = f"{shop} — {tagline or 'Naya collection'}."
    elif lang == "english":
        spoken = f"{shop}. {tagline or 'New collection is here'}."
    else:
        spoken = f"{shop}. {tagline or 'Naya collection aa gaya hai'}."
    if price:
        spoken += f" Sirf {price}." if lang == "hindi" else f" Only {price}."

    bt = (business_type or "fashion").lower()
    if bt == "jewelry":
        scene = (
            f"Ultra-realistic premium jewelry television commercial in 9:16 portrait. "
            f"Attractive young Indian model (age 24-28, warm skin, elegant styled hair, subtle bridal-glow makeup) "
            f"wears the EXACT {category} jewelry piece from the reference image. Slow luxury dolly-in camera move, "
            f"model gracefully turns her head, gentle hand-to-neck gesture showcasing the piece, then a soft smile at camera. "
            f"Dark velvet showroom background with warm bokeh spotlights, cinematic golden-hour lighting, "
            f"reflections on the metal. Style: Tanishq / Malabar Gold TV commercial."
        )
    elif bt == "restaurant":
        scene = (
            f"Ultra-realistic premium restaurant television commercial in 9:16 portrait. Cinematic slow overhead pan "
            f"across the EXACT {details.get('dish_name', category)} dish from the reference image on a beautifully styled table "
            f"(brass thali or wooden board, fresh garnish, drizzle of sauce, gentle steam). Camera slowly pushes in on the dish. "
            f"Then cut to a warm Indian chef or model smiling at camera. Golden-hour window light, shallow depth of field, "
            f"appetizing colors. Style: Zomato / Swiggy premium restaurant ad."
        )
    elif bt == "bookstore":
        scene = (
            f"Ultra-realistic premium book store television commercial in 9:16 portrait. "
            f"Cinematic slow push-in on the EXACT book from the reference image resting on a warm wooden table with "
            f"a reading lamp, cup of chai, and blurred bookshelves behind. A young Indian model in casual smart attire "
            f"gently picks up the book, flips a page, then looks at camera with a warm inviting smile. "
            f"Golden warm lighting, filmic depth of field. Style: Amazon Kindle / Crossword premium ad."
        )
    elif bt == "general":
        scene = (
            f"Ultra-realistic premium product television commercial in 9:16 portrait. "
            f"Cinematic slow 3D-style rotation and push-in on the EXACT product from the reference image on a clean "
            f"minimalist podium. Subtle spotlight, soft ambient reflection. A young Indian presenter appears mid-frame, "
            f"presents the product elegantly, and smiles at camera. Style: Apple / Boat / Nothing product commercial."
        )
    else:  # fashion
        scene = (
            f"Ultra-realistic premium Indian fashion TELEVISION COMMERCIAL in 9:16 portrait, styled like a "
            f"Manyavar / FabIndia / ZARA India ad. A young Indian model (age 22-28, warm skin, natural fresh makeup, "
            f"confident poise) wears the EXACT same {category} garment from the reference image. "
            f"Opening: slow cinematic dolly-in as the model walks two steps forward on a premium showroom runway. "
            f"Middle: subtle graceful pose change, slight twirl, then a warm confident smile at camera. "
            f"End: hero hold with slight camera pull-back. Premium clothing showroom background with soft blurred "
            f"chandeliers and mannequins, cinematic warm studio lighting, magazine-quality DSLR aesthetic, "
            f"vibrant realistic fabric movement. 24fps filmic look."
        )

    return (
        f"{scene}\n\n"
        f"CRITICAL PRESERVATION: Preserve the EXACT colors, patterns, prints, textures, embroidery, and cut of the "
        f"reference item with ZERO alterations. No color shift, no design change. Model's ethnicity is unmistakably Indian.\n\n"
        f"AUDIO: The model naturally speaks this short line in {lang}, matching lip movement, warm confident TV-anchor tone, "
        f"with subtle natural breathing:\n"
        f"\"{spoken}\"\n\n"
        f"NO on-screen text, NO subtitles, NO watermark, NO logo. Realistic anatomy, realistic ambient room tone, "
        f"cinematic premium TV-commercial finish, strong final product hero-hold. 12 seconds total."
    )

def _sora_generate(prompt: str, image_path: str, size: str = "720x1280", duration: int = 4, max_wait: int = 600) -> Optional[bytes]:
    """Direct multipart call to the Emergent-proxied Sora Videos API.
    Uses `input_reference` (correct field per current OpenAI Videos API)."""
    base_url = (os.environ.get("INTEGRATION_PROXY_URL") or "https://integrations.emergentagent.com").rstrip("/") + "/llm/openai/v1"
    headers = {"Authorization": f"Bearer {EMERGENT_LLM_KEY}"}
    # 1) Create video
    with open(image_path, "rb") as f:
        files = {"input_reference": (os.path.basename(image_path), f.read(), "image/jpeg")}
    data = {"model": "sora-2", "prompt": prompt, "size": size, "seconds": str(duration)}
    r = requests.post(f"{base_url}/videos", headers=headers, data=data, files={"input_reference": files["input_reference"]}, timeout=60)
    if r.status_code >= 400:
        raise RuntimeError(f"Sora create failed ({r.status_code}): {r.text[:400]}")
    op_id = r.json().get("id")
    if not op_id:
        raise RuntimeError(f"No operation id in response: {r.text[:300]}")

    # 2) Poll for completion
    import time
    start = time.time()
    poll = 10
    last_status = None
    while time.time() - start < max_wait:
        st = requests.get(f"{base_url}/videos/{op_id}", headers=headers, timeout=30)
        if st.status_code >= 400:
            raise RuntimeError(f"Sora status failed ({st.status_code}): {st.text[:300]}")
        js = st.json()
        status = js.get("status")
        last_status = status
        if status == "completed":
            break
        if status == "failed":
            err = js.get("error") or js
            raise RuntimeError(f"Sora job failed: {str(err)[:400]}")
        time.sleep(poll)
    else:
        raise TimeoutError(f"Sora job timed out (last status: {last_status})")

    # 3) Download content
    dl = requests.get(f"{base_url}/videos/{op_id}/content", headers=headers, timeout=120)
    if dl.status_code >= 400:
        raise RuntimeError(f"Sora download failed ({dl.status_code}): {dl.text[:300]}")
    return dl.content

async def _run_video_job(job_id: str, ad_id: str, user_id: str, ref_bytes: bytes, ref_mime: str, prompt: str, model: str, duration: int):
    def _sync():
        # Resize/crop reference image to Sora's required 720x1280 portrait
        from PIL import Image as PILImage
        from io import BytesIO
        target_w, target_h = 720, 1280
        with PILImage.open(BytesIO(ref_bytes)) as img:
            img = img.convert("RGB")
            src_w, src_h = img.size
            src_ratio = src_w / src_h
            tgt_ratio = target_w / target_h
            if src_ratio > tgt_ratio:
                new_w = int(src_h * tgt_ratio)
                left = (src_w - new_w) // 2
                img = img.crop((left, 0, left + new_w, src_h))
            else:
                new_h = int(src_w / tgt_ratio)
                top = (src_h - new_h) // 2
                img = img.crop((0, top, src_w, top + new_h))
            img = img.resize((target_w, target_h), PILImage.LANCZOS)
            buf = BytesIO()
            img.save(buf, format="JPEG", quality=92)
            processed_bytes = buf.getvalue()

        with tempfile.NamedTemporaryFile(delete=False, suffix=".jpg") as tf:
            tf.write(processed_bytes)
            tmp_path = tf.name
        try:
            return _sora_generate(prompt=prompt, image_path=tmp_path, size="720x1280", duration=duration, max_wait=600)
        finally:
            try: os.unlink(tmp_path)
            except Exception: pass

    try:
        await db.video_jobs.update_one({"id": job_id}, {"$set": {"status": "generating", "started_at": now_utc().isoformat()}})
        video_bytes = await run_in_threadpool(_sync)
        if not video_bytes:
            raise RuntimeError("Sora returned empty video")
        video_path = f"{APP_NAME}/videos/{user_id}/{uuid.uuid4()}.mp4"
        await run_in_threadpool(put_object, video_path, video_bytes, "video/mp4")
        # Attach to ad
        await db.ads.update_one({"id": ad_id, "user_id": user_id}, {"$set": {"video_path": video_path}})
        await db.video_jobs.update_one({"id": job_id}, {"$set": {
            "status": "completed",
            "video_path": video_path,
            "completed_at": now_utc().isoformat(),
        }})
    except Exception as e:
        logger.error(f"Video job {job_id} failed: {e}")
        await db.video_jobs.update_one({"id": job_id}, {"$set": {
            "status": "failed",
            "error": str(e)[:500],
            "completed_at": now_utc().isoformat(),
        }})

@api_router.post("/ads/{ad_id}/video")
async def start_video_job(ad_id: str, user: dict = Depends(get_current_user)):
    ad = await db.ads.find_one({"id": ad_id, "user_id": user["id"]}, {"_id": 0})
    if not ad:
        raise HTTPException(404, "Ad not found")
    # Prevent duplicate concurrent jobs
    existing = await db.video_jobs.find_one({"ad_id": ad_id, "status": {"$in": ["queued", "generating"]}}, {"_id": 0})
    if existing:
        return {"job": existing}
    # If already has video, return job with completed status
    if ad.get("video_path"):
        return {"job": {"id": str(uuid.uuid4()), "ad_id": ad_id, "status": "completed", "video_path": ad["video_path"]}}

    # Check entitlement (video also consumes a credit — 1 ad slot equivalent)
    ent = await db.entitlements.find_one({"user_id": user["id"]})
    if not ent or ent.get("status") not in {"active", "authenticated"}:
        raise HTTPException(402, "No active subscription. Please upgrade to make videos.")

    # Load reference image (use generated_image_path so model & scene match the AI ad image)
    ref_path = ad.get("generated_image_path")
    if not ref_path:
        raise HTTPException(400, "Ad has no generated image to use as reference")
    try:
        img_bytes, img_ct = await run_in_threadpool(get_object, ref_path)
    except Exception as e:
        raise HTTPException(400, f"Could not load ad image: {e}")

    prompt = _video_prompt_for(
        ad.get("business_type", "fashion"),
        ad.get("category", ""),
        ad.get("details", {}) or {},
        ad.get("tagline", ""),
        ad.get("price", ""),
        ad.get("shop_name", user.get("shop_name", "")),
        ad.get("voiceover_lang", "hindi"),
    )
    job = {
        "id": str(uuid.uuid4()),
        "ad_id": ad_id,
        "user_id": user["id"],
        "status": "queued",
        "created_at": now_utc().isoformat(),
    }
    await db.video_jobs.insert_one(job.copy())

    # Kick off background task (fire and forget) — 12 seconds premium TV ad
    asyncio.create_task(_run_video_job(job["id"], ad_id, user["id"], img_bytes, img_ct or "image/jpeg", prompt, "sora-2", 12))

    return {"job": job}

@api_router.get("/video-jobs/{job_id}")
async def get_video_job(job_id: str, user: dict = Depends(get_current_user)):
    job = await db.video_jobs.find_one({"id": job_id, "user_id": user["id"]}, {"_id": 0})
    if not job:
        raise HTTPException(404, "Job not found")
    if job.get("status") == "completed" and job.get("video_path"):
        job["token"] = _file_token(job["video_path"])
    return {"job": job}

# ------------------ Subscription (MOCKED for MVP) ------------------

@api_router.get("/subscription")
async def get_subscription(user: dict = Depends(get_current_user)):
    ent = await db.entitlements.find_one({"user_id": user["id"]}, {"_id": 0})
    return {"entitlement": ent}

@api_router.post("/subscription/mock-subscribe")
async def mock_subscribe(user: dict = Depends(get_current_user)):
    """MOCKED subscription activation for MVP. In production this would create a Razorpay subscription."""
    await db.entitlements.update_one(
        {"user_id": user["id"]},
        {"$set": {
            "plan": "starter",
            "status": "active",
            "ads_limit": 100,
            "ads_used": 0,
            "amount_inr": 2000,
            "period_started_at": now_utc().isoformat(),
            "next_billing_at": (now_utc() + timedelta(days=30)).isoformat(),
            "mocked": True,
        }},
        upsert=True,
    )
    ent = await db.entitlements.find_one({"user_id": user["id"]}, {"_id": 0})
    return {"entitlement": ent, "message": "Starter plan activated (mocked)."}

# ------------------ Health ------------------

@api_router.get("/")
async def root():
    return {"message": "Dukandar Ad Maker API", "status": "ok"}

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
