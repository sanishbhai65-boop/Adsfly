"""Iteration 3 – Sora 2 video generation endpoints.

Credit-safe: We DO NOT trigger real Sora 2 generation. All state exercised
via direct MongoDB writes to db.ads / db.video_jobs. One completed video
already exists from the main agent's manual verification and is reused.
"""
import os
import time
import uuid
import pytest
import requests
from pathlib import Path
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]

_ts = int(time.time()) % 100000
PHONE_V1 = f"TEST_V1{_ts:05d}"
PHONE_V2 = f"TEST_V2{_ts:05d}"


@pytest.fixture(scope="module")
def mdb():
    c = MongoClient(MONGO_URL)
    try:
        yield c[DB_NAME]
    finally:
        c.close()


def _register(api, base_url, phone, name, shop):
    r = api.post(f"{base_url}/api/auth/register", json={
        "name": name, "phone": phone, "shop_name": shop, "business_type": "fashion"
    })
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture(scope="module")
def user_v1(base_url, api):
    body = _register(api, base_url, PHONE_V1, "TEST V1", "TEST V Shop 1")
    # Activate paid plan
    h = {"Authorization": f"Bearer {body['token']}"}
    r = api.post(f"{base_url}/api/subscription/mock-subscribe", headers=h)
    assert r.status_code == 200
    return body


@pytest.fixture(scope="module")
def user_v2(base_url, api):
    body = _register(api, base_url, PHONE_V2, "TEST V2", "TEST V Shop 2")
    return body


@pytest.fixture(scope="module")
def headers_v1(user_v1):
    return {"Authorization": f"Bearer {user_v1['token']}"}


@pytest.fixture(scope="module")
def headers_v2(user_v2):
    return {"Authorization": f"Bearer {user_v2['token']}"}


def _make_seed_ad(mdb, user_id, generated_image_path="dukandar-ad-maker/ads/seed/fake.png",
                  video_path=None, business_type="fashion"):
    ad = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "business_type": business_type,
        "product_image_paths": ["dukandar-ad-maker/uploads/seed/fake.jpg"],
        "product_image_path": "dukandar-ad-maker/uploads/seed/fake.jpg",
        "generated_image_path": generated_image_path,
        "category": "Kurta",
        "details": {"fabric": "Cotton"},
        "fabric": "Cotton",
        "sizes": ["M"],
        "tagline": "TEST tagline",
        "price": "999",
        "voiceover_lang": "hindi",
        "shop_name": "TEST V Shop 1",
        "created_at": "2026-01-01T00:00:00+00:00",
    }
    if video_path:
        ad["video_path"] = video_path
    mdb.ads.insert_one(ad.copy())
    ad.pop("_id", None)
    return ad


@pytest.fixture(scope="module")
def cleanup(mdb, user_v1, user_v2):
    yield
    uids = [user_v1["user"]["id"], user_v2["user"]["id"]]
    mdb.ads.delete_many({"user_id": {"$in": uids}})
    mdb.video_jobs.delete_many({"user_id": {"$in": uids}})
    mdb.entitlements.delete_many({"user_id": {"$in": uids}})
    mdb.users.delete_many({"id": {"$in": uids}})


# ============================================================
# POST /api/ads/{ad_id}/video — auth / error paths (NO real Sora call)
# ============================================================
class TestStartVideoAuthAndErrors:
    def test_start_video_requires_auth(self, base_url, api):
        r = api.post(f"{base_url}/api/ads/does-not-matter/video")
        assert r.status_code == 401

    def test_start_video_unknown_ad_404(self, base_url, api, headers_v1):
        r = api.post(f"{base_url}/api/ads/unknown-ad-id-xyz/video", headers=headers_v1)
        assert r.status_code == 404

    def test_start_video_wrong_owner_404(self, base_url, api, headers_v2, mdb, user_v1, cleanup):
        # Ad belongs to v1, v2 tries → 404 (cross-user isolation)
        ad = _make_seed_ad(mdb, user_v1["user"]["id"])
        r = api.post(f"{base_url}/api/ads/{ad['id']}/video", headers=headers_v2)
        assert r.status_code == 404

    def test_start_video_no_generated_image_400(self, base_url, api, headers_v1, mdb, user_v1):
        # Seed an ad without generated_image_path
        ad = {
            "id": str(uuid.uuid4()),
            "user_id": user_v1["user"]["id"],
            "business_type": "fashion",
            "category": "Kurta",
            "details": {},
            "created_at": "2026-01-01T00:00:00+00:00",
        }
        mdb.ads.insert_one(ad.copy())
        # First: dedup check passes (no job), video_path absent → then load ref → 400
        r = api.post(f"{base_url}/api/ads/{ad['id']}/video", headers=headers_v1)
        assert r.status_code == 400, r.text

    def test_start_video_no_entitlement_402(self, base_url, api, mdb, user_v2):
        """user_v2 has trial with status=active by default. Flip to inactive, then call."""
        uid = user_v2["user"]["id"]
        # Make an ad
        ad = _make_seed_ad(mdb, uid)
        # Force entitlement inactive
        mdb.entitlements.update_one({"user_id": uid}, {"$set": {"status": "inactive"}})
        h = {"Authorization": f"Bearer {user_v2['token']}"}
        r = api.post(f"{base_url}/api/ads/{ad['id']}/video", headers=h)
        assert r.status_code == 402, r.text
        # Restore for downstream tests
        mdb.entitlements.update_one({"user_id": uid}, {"$set": {"status": "active"}})


# ============================================================
# Video path returned when ad already has video_path — no Sora call
# ============================================================
class TestAlreadyHasVideo:
    def test_returns_completed_when_video_path_set(self, base_url, api, headers_v1, mdb, user_v1):
        fake_video_path = f"dukandar-ad-maker/videos/{user_v1['user']['id']}/seed-existing.mp4"
        ad = _make_seed_ad(mdb, user_v1["user"]["id"], video_path=fake_video_path)
        r = api.post(f"{base_url}/api/ads/{ad['id']}/video", headers=headers_v1)
        assert r.status_code == 200, r.text
        job = r.json()["job"]
        assert job["status"] == "completed"
        assert job["video_path"] == fake_video_path
        assert job["ad_id"] == ad["id"]


# ============================================================
# Dedup: seed an in-progress job and verify same job returned
# ============================================================
class TestDedupInProgress:
    def test_dedup_returns_same_running_job(self, base_url, api, headers_v1, mdb, user_v1):
        ad = _make_seed_ad(mdb, user_v1["user"]["id"])
        # Seed an active in-progress job for that ad
        seed_job = {
            "id": str(uuid.uuid4()),
            "ad_id": ad["id"],
            "user_id": user_v1["user"]["id"],
            "status": "generating",
            "created_at": "2026-01-01T00:00:00+00:00",
        }
        mdb.video_jobs.insert_one(seed_job.copy())
        r = api.post(f"{base_url}/api/ads/{ad['id']}/video", headers=headers_v1)
        assert r.status_code == 200, r.text
        job = r.json()["job"]
        assert job["id"] == seed_job["id"], "Should dedup — same job id returned"
        assert job["status"] == "generating"
        assert "_id" not in job


# ============================================================
# GET /api/video-jobs/{job_id}
# ============================================================
class TestGetVideoJob:
    def test_get_unknown_job_404(self, base_url, api, headers_v1):
        r = api.get(f"{base_url}/api/video-jobs/unknown-job-id", headers=headers_v1)
        assert r.status_code == 404

    def test_get_job_requires_auth(self, base_url, api):
        r = api.get(f"{base_url}/api/video-jobs/whatever")
        assert r.status_code == 401

    def test_get_completed_returns_token(self, base_url, api, headers_v1, mdb, user_v1):
        fake_path = f"dukandar-ad-maker/videos/{user_v1['user']['id']}/completed.mp4"
        job_id = str(uuid.uuid4())
        mdb.video_jobs.insert_one({
            "id": job_id,
            "ad_id": "dummy-ad",
            "user_id": user_v1["user"]["id"],
            "status": "completed",
            "video_path": fake_path,
            "created_at": "2026-01-01T00:00:00+00:00",
            "completed_at": "2026-01-01T00:05:00+00:00",
        })
        r = api.get(f"{base_url}/api/video-jobs/{job_id}", headers=headers_v1)
        assert r.status_code == 200, r.text
        job = r.json()["job"]
        assert job["status"] == "completed"
        assert job["video_path"] == fake_path
        assert "token" in job and len(job["token"]) == 32
        assert "_id" not in job

    def test_cross_user_isolation_404(self, base_url, api, headers_v2, mdb, user_v1):
        """A job belonging to v1 must not be fetchable by v2."""
        job_id = str(uuid.uuid4())
        mdb.video_jobs.insert_one({
            "id": job_id,
            "ad_id": "some-ad",
            "user_id": user_v1["user"]["id"],
            "status": "completed",
            "video_path": "x/y/z.mp4",
        })
        r = api.get(f"{base_url}/api/video-jobs/{job_id}", headers=headers_v2)
        assert r.status_code == 404

    def test_get_failed_job_returns_error(self, base_url, api, headers_v1, mdb, user_v1):
        """Regression: failed jobs are still queryable with status=failed + error field."""
        job_id = str(uuid.uuid4())
        mdb.video_jobs.insert_one({
            "id": job_id,
            "ad_id": "some-ad",
            "user_id": user_v1["user"]["id"],
            "status": "failed",
            "error": "Sora returned empty video",
            "created_at": "2026-01-01T00:00:00+00:00",
        })
        r = api.get(f"{base_url}/api/video-jobs/{job_id}", headers=headers_v1)
        assert r.status_code == 200
        job = r.json()["job"]
        assert job["status"] == "failed"
        assert "Sora returned empty" in job["error"]
        assert "token" not in job  # no token for failed job


# ============================================================
# Downloadable video via /api/files/{path}?token=...
# ============================================================
class TestVideoDownload:
    def test_download_video_with_token(self, base_url, api, headers_v1, user_v1):
        """Upload a small fake MP4-like blob, then verify signed-token download works."""
        # Upload via /api/upload to get it into object storage
        fake_mp4 = b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 512
        files = {"file": ("clip.mp4", fake_mp4, "video/mp4")}
        r = api.post(f"{base_url}/api/upload", headers=headers_v1, files=files)
        assert r.status_code == 200, r.text
        path = r.json()["path"]

        # Get file token
        rt = api.get(f"{base_url}/api/file-token", headers=headers_v1, params={"path": path})
        assert rt.status_code == 200
        token = rt.json()["token"]

        # Download
        r2 = api.get(f"{base_url}/api/files/{path}", params={"token": token})
        assert r2.status_code == 200
        ct = r2.headers.get("Content-Type", "")
        # upload endpoint stores whatever the client sent as content_type
        assert "video" in ct or "octet" in ct or ct.startswith("application/"), f"Unexpected CT: {ct}"
        assert len(r2.content) == len(fake_mp4)


# ============================================================
# GET /api/ads includes video_path when set
# ============================================================
class TestListAdsHasVideoPath:
    def test_list_ads_includes_video_path(self, base_url, api, headers_v1, mdb, user_v1):
        vpath = f"dukandar-ad-maker/videos/{user_v1['user']['id']}/list-check.mp4"
        _make_seed_ad(mdb, user_v1["user"]["id"], video_path=vpath)
        r = api.get(f"{base_url}/api/ads", headers=headers_v1)
        assert r.status_code == 200
        ads = r.json()["ads"]
        matches = [a for a in ads if a.get("video_path") == vpath]
        assert matches, "Ad with video_path should be present in list"
        for a in ads:
            assert "_id" not in a
