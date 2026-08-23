import React, { useState, useEffect, useMemo } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator, Modal, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from "expo-audio";

import { colors, spacing, radius, font, shadow, heroGradient, SIZES, BUSINESS_TYPES, BusinessConfig, findBusiness, DetailField } from "@/src/theme";
import { useAuth } from "@/src/auth-context";
import { api } from "@/src/api";

const MAX_IMAGES = 5;

type UploadItem = { key: string; localUri: string; path?: string; uploading: boolean; error?: string };

export default function HomeScreen() {
  const { user, entitlement, refresh } = useAuth();
  const router = useRouter();

  // Business type: default to user's, overridable per-ad
  const [businessKey, setBusinessKey] = useState<string>(user?.business_type || "fashion");
  const biz = useMemo<BusinessConfig>(() => findBusiness(businessKey), [businessKey]);

  const [images, setImages] = useState<UploadItem[]>([]);
  const [category, setCategory] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, string>>({});
  const [sizes, setSizes] = useState<string[]>([]);
  const [tagline, setTagline] = useState("");
  const [price, setPrice] = useState("");
  const [generating, setGenerating] = useState(false);
  const [pickerOpen, setPickerOpen] = useState<null | { kind: "cat" | "field"; fieldKey?: string; label: string; options: string[] }>(null);
  const [toast, setToast] = useState<{ msg: string; kind: "error" | "info" } | null>(null);
  const [bizSwitchOpen, setBizSwitchOpen] = useState(false);

  // Reset fields when business changes
  useEffect(() => {
    setCategory(null);
    setDetails({});
    setSizes([]);
  }, [businessKey]);

  // Sync business type when user profile changes
  useEffect(() => { if (user?.business_type) setBusinessKey(user.business_type); }, [user?.business_type]);

  const showToast = (msg: string, kind: "error" | "info" = "error") => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 3500);
  };

  // ---- Voice command (tap to toggle) ----
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recState = useAudioRecorderState(recorder);
  const [voiceBusy, setVoiceBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        await AudioModule.requestRecordingPermissionsAsync();
        await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      } catch { /* likely web without recorder support */ }
    })();
  }, []);

  const toggleVoice = async () => {
    try {
      if (voiceBusy) return;
      if (recState.isRecording) {
        setVoiceBusy(true);
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) { showToast("Recording nahi mila"); setVoiceBusy(false); return; }
        const isWebm = uri.toLowerCase().includes("webm");
        const lang = user?.voiceover_lang || "hindi";
        const r = await api.transcribe(uri, isWebm ? "voice.webm" : "voice.m4a", isWebm ? "audio/webm" : "audio/mp4", lang);
        if (r.text) {
          setTagline(prev => prev ? `${prev} ${r.text}` : r.text);
          showToast(`Bola: "${r.text.slice(0, 40)}${r.text.length > 40 ? "…" : ""}"`, "info");
        } else {
          showToast("Kuch sunai nahi diya. Zor se boliye.");
        }
      } else {
        try {
          const perm = await AudioModule.requestRecordingPermissionsAsync();
          if (!perm?.granted) { showToast("Microphone ki permission chahiye"); return; }
        } catch {}
        await recorder.prepareToRecordAsync();
        recorder.record();
      }
    } catch (e: any) {
      showToast(e?.message || "Voice recording nahi ho payi");
    } finally {
      setVoiceBusy(false);
    }
  };

  // ---- Image picker ----
  const pickImages = async (fromCamera: boolean) => {
    if (images.length >= MAX_IMAGES) { showToast(`Max ${MAX_IMAGES} photos allowed`); return; }
    try {
      let res;
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { showToast("Camera ki permission chahiye"); return; }
        res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.85 });
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) { showToast("Gallery ki permission chahiye"); return; }
        res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, allowsMultipleSelection: true, selectionLimit: MAX_IMAGES - images.length });
      }
      if (res.canceled || !res.assets?.length) return;
      const assets = res.assets.slice(0, MAX_IMAGES - images.length);
      const newItems: UploadItem[] = assets.map(a => ({ key: `${Date.now()}-${Math.random()}`, localUri: a.uri, uploading: true }));
      setImages(prev => [...prev, ...newItems]);
      // Upload each
      for (const item of newItems) {
        const asset = assets.find(a => a.uri === item.localUri)!;
        const name = asset.fileName || `product-${Date.now()}.jpg`;
        const type = asset.mimeType || "image/jpeg";
        try {
          const r = await api.upload(asset.uri, name, type);
          setImages(prev => prev.map(x => x.key === item.key ? { ...x, path: r.path, uploading: false } : x));
        } catch (e: any) {
          setImages(prev => prev.map(x => x.key === item.key ? { ...x, uploading: false, error: e.message } : x));
          showToast(`Upload fail: ${e.message}`);
        }
      }
    } catch (e: any) {
      showToast(e.message || "Upload nahi ho paya");
    }
  };

  const removeImage = (key: string) => setImages(prev => prev.filter(x => x.key !== key));

  const uploadedPaths = images.filter(i => !!i.path).map(i => i.path!);
  const anyUploading = images.some(i => i.uploading);

  const requiredFieldsFilled = biz.fields.every(f => f.optional || (details[f.key] && details[f.key].trim().length > 0));

  const canGenerate = !generating && !anyUploading && uploadedPaths.length > 0 && !!category && requiredFieldsFilled;

  const toggleSize = (s: string) => setSizes(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);

  const generate = async () => {
    if (!canGenerate) {
      if (uploadedPaths.length === 0) showToast("Pehle product ki photo upload karein");
      else if (!category) showToast("Category chunein");
      else if (!requiredFieldsFilled) showToast("Sab zaroori fields bharein");
      return;
    }
    try {
      setGenerating(true);
      const r = await api.generateAd({
        product_image_paths: uploadedPaths,
        business_type: businessKey,
        category: category!,
        details,
        sizes: biz.showSizes ? sizes : [],
        tagline: tagline.trim() || undefined,
        price: price.trim() || undefined,
        voiceover_lang: user?.voiceover_lang || "hindi",
      });
      await refresh();
      router.push({ pathname: "/ad-result", params: { adId: r.ad.id, path: r.ad.generated_image_path, tagline: r.ad.tagline, price: r.ad.price, shop: r.ad.shop_name, lang: r.ad.voiceover_lang } });
      // Reset form
      setImages([]); setCategory(null); setDetails({}); setSizes([]); setTagline(""); setPrice("");
    } catch (e: any) {
      showToast(e.message || "Ad banane mein error");
    } finally { setGenerating(false); }
  };

  const remainingAds = (entitlement?.ads_limit ?? 0) - (entitlement?.ads_used ?? 0);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="home-screen">
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.hi}>Namaste 🙏</Text>
          <Text style={styles.shop} numberOfLines={1}>{user?.shop_name}</Text>
        </View>
        <Pressable testID="header-plan" onPress={() => router.push("/(tabs)/plan")} style={styles.chipCounter}>
          <Ionicons name="flash" size={16} color={colors.brand} />
          <Text style={styles.chipCounterTxt}>{Math.max(0, remainingAds)} ads left</Text>
        </Pressable>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 160 }} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <LinearGradient colors={heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroKicker}>AI STUDIO</Text>
            <Text style={styles.heroTitle}>Naya Ad{"\n"}Banao ✨</Text>
            <Text style={styles.heroSub}>Product ki photo do,{"\n"}30 second mein ad ready</Text>
          </View>
          <View style={styles.heroBadge}><Ionicons name="sparkles" size={28} color={colors.brand} /></View>
        </LinearGradient>

        {/* Business Type Switcher */}
        <Pressable testID="biz-switch" onPress={() => setBizSwitchOpen(true)} style={styles.bizBar}>
          <View style={[styles.bizIconWrap, { backgroundColor: biz.color + "22" }]}>
            <Ionicons name={biz.icon as any} size={22} color={biz.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.bizBarKicker}>BUSINESS TYPE</Text>
            <Text style={styles.bizBarTitle}>{biz.labelHindi}</Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.muted} />
        </Pressable>

        {/* Voice Command */}
        <Pressable
          testID="voice-command-btn"
          onPress={toggleVoice}
          style={[styles.voiceCard, recState.isRecording && styles.voiceCardRecording]}
        >
          <View style={[styles.voiceMic, recState.isRecording && { backgroundColor: colors.error }]}>
            {voiceBusy ? <ActivityIndicator color="#fff" /> : <Ionicons name={recState.isRecording ? "square" : "mic"} size={26} color="#fff" />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.voiceTitle}>{recState.isRecording ? "🔴 Recording... Tap to Stop" : "Bol ke Banayein (Voice)"}</Text>
            <Text style={styles.voiceSub}>{recState.isRecording ? "Bolein tagline / offer" : "Tap karke bolo, hum tagline bhar denge"}</Text>
          </View>
        </Pressable>

        {/* STEP 1: Photos */}
        <Text style={styles.sectionLabel}>STEP 1 · Product ki Photos ({images.length}/{MAX_IMAGES})</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imgRow}>
          {images.map(img => (
            <View key={img.key} style={styles.imgTile}>
              <Image source={{ uri: img.localUri }} style={styles.imgTileImg} contentFit="cover" />
              {img.uploading && (
                <View style={styles.imgOverlay}><ActivityIndicator color="#fff" /></View>
              )}
              {img.error && (
                <View style={[styles.imgOverlay, { backgroundColor: "#EF4444BB" }]}><Ionicons name="warning" color="#fff" size={22} /></View>
              )}
              <Pressable testID={`remove-img-${img.key}`} onPress={() => removeImage(img.key)} style={styles.imgClose}>
                <Ionicons name="close" size={16} color="#fff" />
              </Pressable>
            </View>
          ))}
          {images.length < MAX_IMAGES && (
            <>
              <Pressable testID="pick-camera-btn" onPress={() => pickImages(true)} style={styles.addTile}>
                <Ionicons name="camera" size={30} color={colors.brand} />
                <Text style={styles.addTileTxt}>Camera</Text>
              </Pressable>
              <Pressable testID="pick-gallery-btn" onPress={() => pickImages(false)} style={styles.addTile}>
                <Ionicons name="images" size={30} color={colors.brand} />
                <Text style={styles.addTileTxt}>Gallery</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
        <Text style={styles.helperTxt}>Pehli photo AI reference banegi. Baaki photos gallery mein rakhi jayengi.</Text>

        {/* STEP 2: Category */}
        <Text style={styles.sectionLabel}>STEP 2 · {biz.label} — Category</Text>
        <Pressable testID="category-picker" onPress={() => setPickerOpen({ kind: "cat", label: `${biz.labelHindi} — Category`, options: biz.categories })} style={styles.select}>
          <Ionicons name={biz.icon as any} size={22} color={biz.color} />
          <Text style={[styles.selectTxt, !category && { color: "#9CA3AF" }]}>{category || "Category chunein"}</Text>
          <Ionicons name="chevron-down" size={22} color={colors.muted} />
        </Pressable>

        {/* Dynamic Fields */}
        <Text style={styles.sectionLabel}>STEP 3 · Details</Text>
        {biz.fields.map((f: DetailField) => (
          <View key={f.key} style={{ marginBottom: spacing.md }}>
            <Text style={styles.fieldLabel}>{f.label}</Text>
            {f.type === "select" && f.options ? (
              <Pressable
                testID={`field-${f.key}`}
                onPress={() => setPickerOpen({ kind: "field", fieldKey: f.key, label: f.label, options: f.options! })}
                style={styles.select}
              >
                <Ionicons name="list" size={20} color={biz.color} />
                <Text style={[styles.selectTxt, !details[f.key] && { color: "#9CA3AF" }]}>{details[f.key] || `${f.label} chunein`}</Text>
                <Ionicons name="chevron-down" size={20} color={colors.muted} />
              </Pressable>
            ) : (
              <View style={styles.textInputWrap}>
                <Ionicons name="create-outline" size={20} color={biz.color} />
                <TextInput
                  testID={`field-${f.key}`}
                  value={details[f.key] || ""}
                  onChangeText={t => setDetails(prev => ({ ...prev, [f.key]: t }))}
                  placeholder={f.placeholder || f.label}
                  placeholderTextColor="#9CA3AF"
                  style={styles.textInput}
                />
              </View>
            )}
          </View>
        ))}

        {/* Sizes (only fashion) */}
        {biz.showSizes && (
          <>
            <Text style={styles.sectionLabel}>STEP 4 · Available Sizes</Text>
            <View style={styles.sizesWrap}>
              {SIZES.map(s => {
                const active = sizes.includes(s);
                return (
                  <Pressable key={s} testID={`size-chip-${s}`} onPress={() => toggleSize(s)} style={[styles.sizeChip, active && styles.sizeChipActive]}>
                    <Text style={[styles.sizeChipTxt, active && styles.sizeChipTxtActive]}>{s}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {/* Tagline & Price */}
        <Text style={styles.sectionLabel}>STEP {biz.showSizes ? "5" : "4"} · Tagline & Price</Text>
        <View style={styles.textInputWrap}>
          <Ionicons name="megaphone-outline" size={20} color={colors.brand} />
          <TextInput testID="tagline-input" value={tagline} onChangeText={setTagline} placeholder="Diwali Special Offer!" placeholderTextColor="#9CA3AF" style={styles.textInput} />
        </View>
        <View style={styles.textInputWrap}>
          <Ionicons name="pricetag-outline" size={20} color={colors.brand} />
          <TextInput testID="price-input" value={price} onChangeText={setPrice} placeholder="₹ 999" placeholderTextColor="#9CA3AF" style={styles.textInput} />
        </View>
      </ScrollView>

      {/* Toast */}
      {toast && (
        <View style={[styles.toast, toast.kind === "error" ? styles.toastErr : styles.toastInfo]} testID="toast">
          <Ionicons name={toast.kind === "error" ? "alert-circle" : "checkmark-circle"} size={20} color="#fff" />
          <Text style={styles.toastTxt}>{toast.msg}</Text>
        </View>
      )}

      {/* Sticky Bottom CTA */}
      <View style={styles.stickyBottom}>
        <Pressable testID="generate-ad-btn" onPress={generate} disabled={!canGenerate} style={styles.ctaWrap}>
          <LinearGradient colors={canGenerate ? heroGradient : ["#CBD5E1", "#94A3B8"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cta}>
            {generating ? (
              <><ActivityIndicator color="#fff" /><Text style={styles.ctaTxt}>Ad ban raha hai...</Text></>
            ) : anyUploading ? (
              <><ActivityIndicator color="#fff" /><Text style={styles.ctaTxt}>Upload ho raha hai...</Text></>
            ) : (
              <><Ionicons name="sparkles" size={24} color="#fff" /><Text style={styles.ctaTxt}>Ad Banao</Text></>
            )}
          </LinearGradient>
        </Pressable>
      </View>

      {/* Options Picker */}
      <Modal transparent visible={!!pickerOpen} animationType="fade" onRequestClose={() => setPickerOpen(null)}>
        <Pressable style={styles.modalBg} onPress={() => setPickerOpen(null)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>{pickerOpen?.label}</Text>
            <ScrollView style={{ maxHeight: 400 }}>
              {pickerOpen?.options.map(opt => (
                <Pressable
                  key={opt}
                  testID={`option-${opt}`}
                  onPress={() => {
                    if (pickerOpen.kind === "cat") setCategory(opt);
                    else if (pickerOpen.kind === "field" && pickerOpen.fieldKey) setDetails(prev => ({ ...prev, [pickerOpen.fieldKey!]: opt }));
                    setPickerOpen(null);
                  }}
                  style={styles.modalItem}
                >
                  <Text style={styles.modalItemTxt}>{opt}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Business Type Switch */}
      <Modal transparent visible={bizSwitchOpen} animationType="fade" onRequestClose={() => setBizSwitchOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setBizSwitchOpen(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Business Type Change Karein</Text>
            {BUSINESS_TYPES.map(b => (
              <Pressable
                key={b.key}
                testID={`switch-biz-${b.key}`}
                onPress={() => { setBusinessKey(b.key); setBizSwitchOpen(false); }}
                style={[styles.bizRow, businessKey === b.key && { backgroundColor: b.color + "15", borderColor: b.color }]}
              >
                <View style={[styles.bizIconWrap, { backgroundColor: b.color + "22" }]}><Ionicons name={b.icon as any} size={22} color={b.color} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bizRowTitle}>{b.labelHindi}</Text>
                  <Text style={styles.bizRowSub}>{b.label}</Text>
                </View>
                {businessKey === b.key && <Ionicons name="checkmark-circle" size={22} color={b.color} />}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md },
  hi: { color: colors.muted, fontSize: font.sm, fontWeight: "600" },
  shop: { color: colors.onSurface, fontSize: font.xl, fontWeight: "800" },
  chipCounter: { flexDirection: "row", alignItems: "center", gap: spacing.xs, backgroundColor: "#EEF2FF", paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.pill },
  chipCounterTxt: { color: colors.brand, fontWeight: "800", fontSize: font.sm },
  hero: { flexDirection: "row", alignItems: "center", marginHorizontal: spacing.lg, borderRadius: radius.xl, padding: spacing.xl, ...shadow.strong },
  heroKicker: { color: "#FFFFFFCC", fontSize: 11, fontWeight: "800", letterSpacing: 2 },
  heroTitle: { color: "#fff", fontSize: 28, fontWeight: "900", marginTop: 4, lineHeight: 30 },
  heroSub: { color: "#FFFFFFDD", fontSize: font.base, marginTop: spacing.sm, lineHeight: 18 },
  heroBadge: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  bizBar: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginHorizontal: spacing.lg, marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border },
  bizIconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  bizBarKicker: { color: colors.muted, fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  bizBarTitle: { color: colors.onSurface, fontSize: font.lg, fontWeight: "800", marginTop: 2 },
  voiceCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginHorizontal: spacing.lg, marginTop: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: "#F5F3FF", borderWidth: 1.5, borderColor: "#DDD6FE" },
  voiceCardRecording: { backgroundColor: "#FEE2E2", borderColor: "#FCA5A5" },
  voiceMic: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  voiceTitle: { color: colors.onSurface, fontWeight: "800", fontSize: font.lg },
  voiceSub: { color: colors.muted, fontSize: font.sm, marginTop: 2 },
  sectionLabel: { marginHorizontal: spacing.lg, marginTop: spacing.xl, marginBottom: spacing.sm, color: colors.brand, fontSize: font.sm, fontWeight: "800", letterSpacing: 1 },
  fieldLabel: { marginHorizontal: spacing.lg, color: colors.muted, fontSize: font.sm, fontWeight: "700", marginBottom: 4 },
  imgRow: { paddingHorizontal: spacing.lg, gap: spacing.md, paddingVertical: spacing.xs },
  imgTile: { width: 110, height: 130, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surfaceTertiary, position: "relative" },
  imgTileImg: { width: "100%", height: "100%" },
  imgOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "#0009", alignItems: "center", justifyContent: "center" },
  imgClose: { position: "absolute", top: 4, right: 4, width: 26, height: 26, borderRadius: 13, backgroundColor: "#000A", alignItems: "center", justifyContent: "center" },
  addTile: { width: 110, height: 130, borderRadius: radius.lg, borderWidth: 2, borderStyle: "dashed", borderColor: colors.brand, backgroundColor: colors.surfaceSecondary, alignItems: "center", justifyContent: "center", gap: spacing.xs },
  addTileTxt: { color: colors.onSurface, fontWeight: "800", fontSize: font.base },
  helperTxt: { marginHorizontal: spacing.lg, marginTop: spacing.sm, color: colors.muted, fontSize: font.sm },
  select: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginHorizontal: spacing.lg, height: 56, borderRadius: radius.md, backgroundColor: colors.surfaceSecondary, paddingHorizontal: spacing.lg, borderWidth: 1.5, borderColor: colors.border },
  selectTxt: { flex: 1, fontSize: font.lg, color: colors.onSurface, fontWeight: "600" },
  sizesWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginHorizontal: spacing.lg },
  sizeChip: { paddingHorizontal: spacing.lg, height: 40, minWidth: 56, borderRadius: radius.pill, backgroundColor: colors.surfaceSecondary, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  sizeChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  sizeChipTxt: { color: colors.onSurface, fontWeight: "700" },
  sizeChipTxtActive: { color: "#fff" },
  textInputWrap: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginHorizontal: spacing.lg, marginBottom: spacing.md, height: 56, borderRadius: radius.md, backgroundColor: colors.surfaceSecondary, paddingHorizontal: spacing.lg, borderWidth: 1.5, borderColor: colors.border },
  textInput: { flex: 1, fontSize: font.lg, color: colors.onSurface },
  toast: { position: "absolute", left: spacing.lg, right: spacing.lg, bottom: 120, flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, ...shadow.strong },
  toastErr: { backgroundColor: colors.error },
  toastInfo: { backgroundColor: colors.success },
  toastTxt: { color: "#fff", fontWeight: "700", flex: 1 },
  stickyBottom: { position: "absolute", left: 0, right: 0, bottom: 0, padding: spacing.lg, paddingBottom: Platform.OS === "ios" ? 34 : spacing.lg, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  ctaWrap: { borderRadius: radius.md, overflow: "hidden", ...shadow.strong },
  cta: { height: 64, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: spacing.md },
  ctaTxt: { color: "#fff", fontSize: font.xl, fontWeight: "900" },
  modalBg: { flex: 1, backgroundColor: "#0009", justifyContent: "flex-end" },
  modalCard: { backgroundColor: colors.surfaceSecondary, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: spacing.xl, paddingBottom: spacing.xxxl },
  modalTitle: { fontSize: font.xl, fontWeight: "800", marginBottom: spacing.lg, color: colors.onSurface },
  modalItem: { paddingVertical: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.divider },
  modalItemTxt: { fontSize: font.lg, color: colors.onSurface, fontWeight: "600" },
  bizRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, marginBottom: spacing.sm },
  bizRowTitle: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface },
  bizRowSub: { fontSize: font.sm, color: colors.muted, marginTop: 2 },
});
