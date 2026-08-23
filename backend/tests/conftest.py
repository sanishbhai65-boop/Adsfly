import os
import io
import struct
import zlib
import pytest
import requests
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

# Read backend base URL from frontend/.env (public URL used by mobile clients)
frontend_env = Path(__file__).resolve().parents[2] / "frontend" / ".env"
BASE_URL = None
if frontend_env.exists():
    for line in frontend_env.read_text().splitlines():
        line = line.strip()
        if line.startswith("EXPO_PUBLIC_BACKEND_URL"):
            BASE_URL = line.split("=", 1)[1].strip().strip('"').rstrip("/")
            break
if not BASE_URL:
    BASE_URL = os.environ.get("EXPO_BACKEND_URL", "").rstrip("/")

assert BASE_URL, "Public backend URL must be configured"


@pytest.fixture(scope="session")
def base_url():
    return BASE_URL


@pytest.fixture(scope="session")
def api():
    s = requests.Session()
    s.headers.update({"Accept": "application/json"})
    return s


def _make_jpeg_bytes(color=(200, 60, 60)) -> bytes:
    """Return a minimal valid JPEG (100x100 solid) via PIL if available; else a tiny fallback."""
    try:
        from PIL import Image
        img = Image.new("RGB", (100, 100), color)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=80)
        return buf.getvalue()
    except Exception:
        # Ultra-minimal 1x1 JPEG (still valid)
        return bytes.fromhex(
            "ffd8ffe000104a46494600010100000100010000ffdb0043000806060706050806070707"
            "09090808 0a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c28"
            "37292c30313434341f27393d38323c2e333432ffc0000b080001000101011100ffc40014"
            "0001000000000000000000000000000000000000ffc40014100100000000000000000000"
            "00000000000000ffda0008010100003f00d2cfffd9".replace(" ", "")
        )


def _make_wav_bytes(seconds=1, freq=440, rate=16000) -> bytes:
    """Generate a minimal 16-bit PCM WAV file (mono) with a sine tone."""
    import math
    nframes = seconds * rate
    samples = bytearray()
    for i in range(nframes):
        val = int(32767 * 0.2 * math.sin(2 * math.pi * freq * i / rate))
        samples += struct.pack("<h", val)
    data_size = len(samples)
    header = b"RIFF" + struct.pack("<I", 36 + data_size) + b"WAVE"
    header += b"fmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16)
    header += b"data" + struct.pack("<I", data_size)
    return header + bytes(samples)


@pytest.fixture(scope="session")
def sample_jpeg():
    return _make_jpeg_bytes()


@pytest.fixture(scope="session")
def sample_wav():
    return _make_wav_bytes()
