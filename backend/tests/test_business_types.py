"""Iteration 2 — business types + multi-image + updated /transcribe (OpenAISpeechToText).

Reuses conftest.py fixtures (base_url, api, sample_jpeg, sample_wav).
Credits-budget: at most 5 real Nano Banana calls (fashion legacy, jewelry, restaurant,
bookstore/general via single test, multi-image). One image upload is shared.
"""
import time
import pytest

TEST_PHONE = f"TEST_bt{int(time.time()) % 100000:05d}"


# ------------------------------------------------------------------
# Fresh user w/ business_type=jewelry + starter subscription (100 ads)
# ------------------------------------------------------------------
@pytest.fixture(scope="module")
def user_bt(base_url, api):
    r = api.post(f"{base_url}/api/auth/register", json={
        "name": "TEST BT User",
        "phone": TEST_PHONE,
        "shop_name": "TEST BT Shop",
        "business_type": "jewelry",
    })
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["user"]["business_type"] == "jewelry", body["user"]
    return body


@pytest.fixture(scope="module")
def headers_bt(user_bt):
    return {"Authorization": f"Bearer {user_bt['token']}"}


@pytest.fixture(scope="module", autouse=False)
def _starter_sub(base_url, api, headers_bt):
    r = api.post(f"{base_url}/api/subscription/mock-subscribe", headers=headers_bt)
    assert r.status_code == 200, r.text
    return r.json()["entitlement"]


@pytest.fixture(scope="module")
def uploaded_path_bt(base_url, api, headers_bt, sample_jpeg):
    files = {"file": ("bt.jpg", sample_jpeg, "image/jpeg")}
    r = api.post(f"{base_url}/api/upload", headers=headers_bt, files=files)
    assert r.status_code == 200, r.text
    return r.json()["path"]


# ==================================================================
# business_type persistence in register / me / put-me
# ==================================================================
class TestBusinessTypeFlow:
    def test_register_persists_business_type(self, user_bt):
        assert user_bt["user"]["business_type"] == "jewelry"
        assert "_id" not in user_bt["user"]

    def test_me_returns_business_type(self, base_url, api, headers_bt):
        r = api.get(f"{base_url}/api/me", headers=headers_bt)
        assert r.status_code == 200, r.text
        u = r.json()["user"]
        assert u["business_type"] == "jewelry"
        assert "_id" not in u

    def test_put_me_updates_business_type(self, base_url, api, headers_bt):
        r = api.put(f"{base_url}/api/me", headers=headers_bt,
                    json={"business_type": "restaurant"})
        assert r.status_code == 200, r.text
        assert r.json()["user"]["business_type"] == "restaurant"
        # revert for downstream ad-gen tests (which use payload-level business_type anyway)
        api.put(f"{base_url}/api/me", headers=headers_bt, json={"business_type": "jewelry"})

    def test_default_business_type_fashion_when_missing(self, base_url, api):
        phone = f"TEST_dft{int(time.time()) % 100000:05d}"
        r = api.post(f"{base_url}/api/auth/register", json={
            "name": "TEST Default", "phone": phone, "shop_name": "TEST Def Shop",
        })
        assert r.status_code == 200, r.text
        assert r.json()["user"]["business_type"] == "fashion"


# ==================================================================
# Ad generation input validation
# ==================================================================
class TestAdGenerateValidation:
    def test_no_image_returns_400(self, base_url, api, headers_bt, _starter_sub):
        r = api.post(f"{base_url}/api/ads/generate", headers=headers_bt, json={
            "product_image_paths": [],
            "business_type": "jewelry",
            "category": "Necklace",
            "details": {"metal": "Gold"},
        })
        assert r.status_code == 400, r.text


# ==================================================================
# Per-business-type real Nano Banana generation
# ==================================================================
def _assert_ad_ok(body, business_type, category, details_subset=None):
    ad = body["ad"]
    assert ad["business_type"] == business_type, ad
    assert ad["category"] == category
    assert ad["generated_image_path"].startswith("dukandar-ad-maker/ads/")
    assert "_id" not in ad
    assert isinstance(ad.get("product_image_paths"), list)
    assert len(ad["product_image_paths"]) >= 1
    if details_subset:
        for k, v in details_subset.items():
            assert ad["details"].get(k) == v, f"details.{k} mismatch: {ad['details']}"
    # generated image should differ from source (path-wise)
    assert ad["generated_image_path"] != ad["product_image_path"]


class TestAdGenerationBusinessTypes:
    def test_generate_jewelry(self, base_url, api, headers_bt, uploaded_path_bt, _starter_sub):
        payload = {
            "product_image_paths": [uploaded_path_bt],
            "business_type": "jewelry",
            "category": "Necklace",
            "details": {"metal": "Gold", "purity": "22K", "weight": "15", "occasion": "Bridal"},
            "sizes": [],
        }
        r = api.post(f"{base_url}/api/ads/generate", headers=headers_bt, json=payload, timeout=180)
        if r.status_code in (429, 502):
            pytest.xfail(f"Nano Banana upstream ({r.status_code}): {r.text[:200]}")
        assert r.status_code == 200, r.text
        _assert_ad_ok(r.json(), "jewelry", "Necklace",
                      details_subset={"metal": "Gold", "purity": "22K"})

    def test_generate_restaurant(self, base_url, api, headers_bt, uploaded_path_bt, _starter_sub):
        payload = {
            "product_image_paths": [uploaded_path_bt],
            "business_type": "restaurant",
            "category": "Main Course",
            "details": {"dish_name": "Butter Chicken", "cuisine": "North Indian", "veg_type": "Non-Veg"},
        }
        r = api.post(f"{base_url}/api/ads/generate", headers=headers_bt, json=payload, timeout=180)
        if r.status_code in (429, 502):
            pytest.xfail(f"Nano Banana upstream ({r.status_code}): {r.text[:200]}")
        assert r.status_code == 200, r.text
        _assert_ad_ok(r.json(), "restaurant", "Main Course",
                      details_subset={"dish_name": "Butter Chicken", "cuisine": "North Indian"})

    def test_generate_bookstore(self, base_url, api, headers_bt, uploaded_path_bt, _starter_sub):
        payload = {
            "product_image_paths": [uploaded_path_bt],
            "business_type": "bookstore",
            "category": "Fiction",
            "details": {"book_name": "The Alchemist", "author": "Paulo Coelho", "language": "English"},
        }
        r = api.post(f"{base_url}/api/ads/generate", headers=headers_bt, json=payload, timeout=180)
        if r.status_code in (429, 502):
            pytest.xfail(f"Nano Banana upstream ({r.status_code}): {r.text[:200]}")
        assert r.status_code == 200, r.text
        _assert_ad_ok(r.json(), "bookstore", "Fiction",
                      details_subset={"book_name": "The Alchemist", "language": "English"})

    def test_generate_general(self, base_url, api, headers_bt, uploaded_path_bt, _starter_sub):
        payload = {
            "product_image_paths": [uploaded_path_bt],
            "business_type": "general",
            "category": "Gadget",
            "details": {"product_name": "Wireless Earbuds", "description": "Bluetooth 5.3"},
        }
        r = api.post(f"{base_url}/api/ads/generate", headers=headers_bt, json=payload, timeout=180)
        if r.status_code in (429, 502):
            pytest.xfail(f"Nano Banana upstream ({r.status_code}): {r.text[:200]}")
        assert r.status_code == 200, r.text
        _assert_ad_ok(r.json(), "general", "Gadget",
                      details_subset={"product_name": "Wireless Earbuds"})

    def test_generate_multi_image_stores_all_paths(self, base_url, api, headers_bt,
                                                    uploaded_path_bt, sample_jpeg, _starter_sub):
        # Upload two more images
        p2 = api.post(f"{base_url}/api/upload", headers=headers_bt,
                      files={"file": ("bt2.jpg", sample_jpeg, "image/jpeg")}).json()["path"]
        p3 = api.post(f"{base_url}/api/upload", headers=headers_bt,
                      files={"file": ("bt3.jpg", sample_jpeg, "image/jpeg")}).json()["path"]
        payload = {
            "product_image_paths": [uploaded_path_bt, p2, p3],
            "business_type": "fashion",
            "category": "Kurta",
            "details": {"fabric": "Cotton"},
            "sizes": ["M", "L"],
        }
        r = api.post(f"{base_url}/api/ads/generate", headers=headers_bt, json=payload, timeout=180)
        if r.status_code in (429, 502):
            pytest.xfail(f"Nano Banana upstream ({r.status_code}): {r.text[:200]}")
        assert r.status_code == 200, r.text
        ad = r.json()["ad"]
        assert ad["product_image_paths"] == [uploaded_path_bt, p2, p3]
        assert ad["product_image_path"] == uploaded_path_bt  # first is primary
        assert ad["business_type"] == "fashion"
        assert ad["details"].get("fabric") == "Cotton"

    def test_legacy_single_product_image_path_still_works(self, base_url, api, headers_bt,
                                                           uploaded_path_bt, _starter_sub):
        # Uses OLD contract only (no product_image_paths list)
        payload = {
            "product_image_path": uploaded_path_bt,
            "category": "Saree",
            "sizes": [],
            "voiceover_lang": "hindi",
            # no business_type — should fall back to user's or default 'fashion'
            "details": {"fabric": "Silk"},
        }
        r = api.post(f"{base_url}/api/ads/generate", headers=headers_bt, json=payload, timeout=180)
        if r.status_code in (429, 502):
            pytest.xfail(f"Nano Banana upstream ({r.status_code}): {r.text[:200]}")
        assert r.status_code == 200, r.text
        ad = r.json()["ad"]
        assert ad["category"] == "Saree"
        assert ad["product_image_path"] == uploaded_path_bt
        assert uploaded_path_bt in ad["product_image_paths"]
        assert ad["details"].get("fabric") == "Silk"


# ==================================================================
# GET /api/ads returns business_type + details, no _id
# ==================================================================
class TestListAdsShape:
    def test_ads_have_business_type_and_details(self, base_url, api, headers_bt):
        r = api.get(f"{base_url}/api/ads", headers=headers_bt)
        assert r.status_code == 200, r.text
        ads = r.json()["ads"]
        assert isinstance(ads, list)
        if not ads:
            pytest.skip("No ads yet — upstream failures during generation")
        for ad in ads:
            assert "_id" not in ad
            assert "business_type" in ad
            assert "details" in ad
            assert isinstance(ad["details"], dict)


# ==================================================================
# /api/transcribe — must return 200 (previously 502 with raw openai SDK)
# ==================================================================
class TestTranscribeFixed:
    def test_transcribe_silent_wav_returns_200_with_text_field(self, base_url, api,
                                                                headers_bt, sample_wav):
        files = {"audio": ("silent.wav", sample_wav, "audio/wav")}
        data = {"language": "hindi"}
        r = api.post(f"{base_url}/api/transcribe", headers=headers_bt,
                     files=files, data=data, timeout=90)
        assert r.status_code == 200, r.text  # NO xfail — 502 is a regression now
        j = r.json()
        assert "text" in j
        assert isinstance(j["text"], str)
