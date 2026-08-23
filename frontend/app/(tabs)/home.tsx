import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert, ActivityIndicator, Modal, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from "expo-audio";

import { colors, spacing, radius, font, shadow, CATEGORIES, FABRICS, SIZES } from "@/src/theme";
import { useAuth } from "@/src/auth-context";
import { api } from "@/src/api";

export default function HomeScreen() {
  const { user, entitlement, refresh } = useAuth();
  const router = useRouter();
  const [productPath, setProductPath] = useState<string | null>(null);
  const [productLocalUri, setProductLocalUri] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [fabric, setFabric] = useState<string | null>(null);
  const [sizes, setSizes] = useState<string[]>([]);
  const [tagline, setTagline] = useState("");
  const [price, setPrice] = useState("");
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [pickerOpen, setPickerOpen] = useState<"cat" | "fab" | null>(null);

  // voice command
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recState = useAudioRecorderState(recorder);
  const [voiceBusy, setVoiceBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        await AudioModule.requestRecordingPermissionsAsync();
        await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      } catch {}
    })();
  }, []);

  const pickImage = async (fromCamera: boolean) => {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { Alert.alert("Permission", "Camera ki permission chahiye"); return; }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) { Alert.alert("Permission", "Gallery ki permission chahiye"); return; }
      }
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.85 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      setUploading(true);
      setProductLocalUri(asset.uri);
      const name = asset.fileName || `product-${Date.now()}.jpg`;
      const type = asset.mimeType || "image/jpeg";
      const r = await api.upload(asset.uri, name, type);
      setProductPath(r.path);
    } catch (e: any) {
      Alert.alert("Upload failed", e.message || "Try again");
    } finally { setUploading(false); }
  };

  const toggleSize = (s: string) => setSizes(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);

  const canGenerate = !!productPath && !!category && !!fabric && sizes.length > 0 && !generating;

  const startVoice = async () => {
    try {
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (e: any) {
      Alert.alert("Voice", e.message || "Recording start failed");
    }
  };
  const stopVoice = async () => {
    try {
      setVoiceBusy(true);
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) return;
      const lang = user?.voiceover_lang || "hindi";
      const r = await api.transcribe(uri, uri.toLowerCase().endsWith(".webm") ? "voice.webm" : "voice.m4a", uri.toLowerCase().endsWith(".webm") ? "audio/webm" : "audio/mp4", lang);
      if (r.text) setTagline(prev => prev ? `${prev} ${r.text}` : r.text);
    } catch (e: any) {
      Alert.alert("Voice", e.message || "Transcription failed");
    } finally { setVoiceBusy(false); }
  };

  const generate = async () => {
    if (!canGenerate) return;
    try {
      setGenerating(true);
      const r = await api.generateAd({
        product_image_path: productPath!,
        category: category!,
        fabric: fabric!,
        sizes,
        tagline: tagline.trim() || undefined,
        price: price.trim() || undefined,
        voiceover_lang: user?.voiceover_lang || "hindi",
      });
      await refresh();
      router.push({ pathname: "/ad-result", params: { adId: r.ad.id, path: r.ad.generated_image_path, tagline: r.ad.tagline, price: r.ad.price, shop: r.ad.shop_name, lang: r.ad.voiceover_lang } });
      // Reset form
      setProductPath(null); setProductLocalUri(null); setCategory(null); setFabric(null); setSizes([]); setTagline(""); setPrice("");
    } catch (e: any) {
      Alert.alert("Ad Banane Mein Error", e.message || "Try again");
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

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <LinearGradient colors={[colors.brand, colors.brandSecondary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroKicker}>NAYA AD BANAO</Text>
            <Text style={styles.heroTitle}>AI Model{"\n"}Ready in 30s</Text>
            <Text style={styles.heroSub}>Kapde ki photo do, hum professional{"\n"}Indian model ki ad bana denge</Text>
          </View>
          <View style={styles.heroBadge}><Ionicons name="sparkles" size={28} color={colors.brand} /></View>
        </LinearGradient>

        {/* Voice Command */}
        <Pressable
          testID="voice-command-btn"
          onPressIn={startVoice}
          onPressOut={stopVoice}
          style={[styles.voiceCard, recState.isRecording && styles.voiceCardRecording]}
        >
          <View style={[styles.voiceMic, recState.isRecording && { backgroundColor: colors.error }]}>
            {voiceBusy ? <ActivityIndicator color="#fff" /> : <Ionicons name={recState.isRecording ? "mic" : "mic-outline"} size={30} color="#fff" />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.voiceTitle}>{recState.isRecording ? "Bolo, sun raha hoon..." : "Bol ke Banayein"}</Text>
            <Text style={styles.voiceSub}>{recState.isRecording ? "Chhod dein jab ho jaaye" : "Dabaye rakhein aur bolein tagline"}</Text>
          </View>
        </Pressable>

        {/* Upload */}
        <Text style={styles.sectionLabel}>STEP 1 · Kapde ki Photo</Text>
        {productLocalUri ? (
          <View style={styles.uploadedWrap}>
            <Image source={{ uri: productLocalUri }} style={styles.uploadedImg} contentFit="cover" />
            {uploading ? (
              <View style={styles.uploadOverlay}><ActivityIndicator color="#fff" size="large" /><Text style={styles.uploadOverlayTxt}>Upload ho raha hai…</Text></View>
            ) : (
              <Pressable testID="change-photo-btn" onPress={() => { setProductPath(null); setProductLocalUri(null); }} style={styles.changeBtn}>
                <Ionicons name="refresh" size={18} color="#fff" />
                <Text style={styles.changeBtnTxt}>Change Photo</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.uploadRow}>
            <Pressable testID="pick-camera-btn" onPress={() => pickImage(true)} style={styles.uploadBtn}>
              <Ionicons name="camera" size={32} color={colors.brand} />
              <Text style={styles.uploadBtnTxt}>Camera</Text>
            </Pressable>
            <Pressable testID="pick-gallery-btn" onPress={() => pickImage(false)} style={styles.uploadBtn}>
              <Ionicons name="images" size={32} color={colors.brand} />
              <Text style={styles.uploadBtnTxt}>Gallery</Text>
            </Pressable>
          </View>
        )}

        {/* Category */}
        <Text style={styles.sectionLabel}>STEP 2 · Category (Zaroori)</Text>
        <Pressable testID="category-picker" onPress={() => setPickerOpen("cat")} style={styles.select}>
          <Ionicons name="shirt" size={22} color={colors.brand} />
          <Text style={[styles.selectTxt, !category && { color: "#B0AB9C" }]}>{category || "Category chunein"}</Text>
          <Ionicons name="chevron-down" size={22} color={colors.muted} />
        </Pressable>

        {/* Fabric */}
        <Text style={styles.sectionLabel}>STEP 3 · Fabric</Text>
        <Pressable testID="fabric-picker" onPress={() => setPickerOpen("fab")} style={styles.select}>
          <Ionicons name="cellular" size={22} color={colors.brand} />
          <Text style={[styles.selectTxt, !fabric && { color: "#B0AB9C" }]}>{fabric || "Kapde ka fabric chunein"}</Text>
          <Ionicons name="chevron-down" size={22} color={colors.muted} />
        </Pressable>

        {/* Sizes */}
        <Text style={styles.sectionLabel}>STEP 4 · Kaun se Size Available Hai?</Text>
        <View style={styles.sizesWrap}>
          {SIZES.map(s => {
            const active = sizes.includes(s);
            return (
              <Pressable
                key={s}
                testID={`size-chip-${s}`}
                onPress={() => toggleSize(s)}
                style={[styles.sizeChip, active && styles.sizeChipActive]}
              >
                <Text style={[styles.sizeChipTxt, active && styles.sizeChipTxtActive]}>{s}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Tagline & Price */}
        <Text style={styles.sectionLabel}>STEP 5 · Tagline & Price (Optional)</Text>
        <View style={styles.textInputWrap}>
          <Ionicons name="megaphone-outline" size={20} color={colors.brand} />
          <TextInput
            testID="tagline-input"
            value={tagline}
            onChangeText={setTagline}
            placeholder="Diwali Special Offer!"
            placeholderTextColor="#B0AB9C"
            style={styles.textInput}
          />
        </View>
        <View style={styles.textInputWrap}>
          <Ionicons name="pricetag-outline" size={20} color={colors.brand} />
          <TextInput
            testID="price-input"
            value={price}
            onChangeText={setPrice}
            placeholder="₹ 999"
            placeholderTextColor="#B0AB9C"
            keyboardType="default"
            style={styles.textInput}
          />
        </View>
      </ScrollView>

      {/* Sticky Bottom CTA */}
      <View style={styles.stickyBottom}>
        <Pressable
          testID="generate-ad-btn"
          onPress={generate}
          disabled={!canGenerate}
          style={[styles.cta, !canGenerate && styles.ctaDisabled]}
        >
          {generating ? (
            <>
              <ActivityIndicator color="#fff" />
              <Text style={styles.ctaTxt}>Ad ban raha hai...</Text>
            </>
          ) : (
            <>
              <Ionicons name="sparkles" size={24} color="#fff" />
              <Text style={styles.ctaTxt}>Ad Banao</Text>
            </>
          )}
        </Pressable>
      </View>

      {/* Picker Modal */}
      <Modal transparent visible={!!pickerOpen} animationType="fade" onRequestClose={() => setPickerOpen(null)}>
        <Pressable style={styles.modalBg} onPress={() => setPickerOpen(null)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>{pickerOpen === "cat" ? "Category chunein" : "Fabric chunein"}</Text>
            <ScrollView style={{ maxHeight: 400 }}>
              {(pickerOpen === "cat" ? CATEGORIES : FABRICS).map(opt => (
                <Pressable
                  key={opt}
                  testID={`option-${opt}`}
                  onPress={() => {
                    if (pickerOpen === "cat") setCategory(opt); else setFabric(opt);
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md },
  hi: { color: colors.muted, fontSize: font.sm, fontWeight: "600" },
  shop: { color: colors.onSurface, fontSize: font.xl, fontWeight: "800" },
  chipCounter: { flexDirection: "row", alignItems: "center", gap: spacing.xs, backgroundColor: "#FFEED8", paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.pill },
  chipCounterTxt: { color: colors.brand, fontWeight: "800", fontSize: font.sm },
  hero: { flexDirection: "row", alignItems: "center", marginHorizontal: spacing.lg, borderRadius: radius.lg, padding: spacing.xl, ...shadow.strong },
  heroKicker: { color: "#FFFFFFCC", fontSize: 11, fontWeight: "800", letterSpacing: 2 },
  heroTitle: { color: "#fff", fontSize: 28, fontWeight: "900", marginTop: 4, lineHeight: 30 },
  heroSub: { color: "#FFFFFFDD", fontSize: font.base, marginTop: spacing.sm, lineHeight: 18 },
  heroBadge: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  voiceCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginHorizontal: spacing.lg, marginTop: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.brandTertiary, ...shadow.card },
  voiceCardRecording: { backgroundColor: "#FFDCA1" },
  voiceMic: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  voiceTitle: { color: colors.onSurface, fontWeight: "800", fontSize: font.lg },
  voiceSub: { color: "#5C4A1A", fontSize: font.sm, marginTop: 2 },
  sectionLabel: { marginHorizontal: spacing.lg, marginTop: spacing.xl, marginBottom: spacing.sm, color: colors.brand, fontSize: font.sm, fontWeight: "800", letterSpacing: 1 },
  uploadRow: { flexDirection: "row", gap: spacing.md, marginHorizontal: spacing.lg },
  uploadBtn: { flex: 1, height: 130, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.brand, borderStyle: "dashed", backgroundColor: colors.surfaceSecondary, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  uploadBtnTxt: { color: colors.onSurface, fontWeight: "800", fontSize: font.lg },
  uploadedWrap: { marginHorizontal: spacing.lg, height: 220, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surfaceTertiary },
  uploadedImg: { width: "100%", height: "100%" },
  uploadOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "#0009", alignItems: "center", justifyContent: "center", gap: spacing.md },
  uploadOverlayTxt: { color: "#fff", fontWeight: "700" },
  changeBtn: { position: "absolute", right: spacing.md, bottom: spacing.md, flexDirection: "row", gap: spacing.xs, alignItems: "center", backgroundColor: "#000A", paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.pill },
  changeBtnTxt: { color: "#fff", fontWeight: "700" },
  select: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginHorizontal: spacing.lg, height: 60, borderRadius: radius.md, backgroundColor: colors.surfaceSecondary, paddingHorizontal: spacing.lg, borderWidth: 1.5, borderColor: colors.border },
  selectTxt: { flex: 1, fontSize: font.lg, color: colors.onSurface, fontWeight: "600" },
  sizesWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginHorizontal: spacing.lg },
  sizeChip: { paddingHorizontal: spacing.lg, height: 40, minWidth: 56, borderRadius: radius.pill, backgroundColor: colors.surfaceSecondary, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  sizeChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  sizeChipTxt: { color: colors.onSurface, fontWeight: "700" },
  sizeChipTxtActive: { color: "#fff" },
  textInputWrap: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginHorizontal: spacing.lg, marginBottom: spacing.md, height: 56, borderRadius: radius.md, backgroundColor: colors.surfaceSecondary, paddingHorizontal: spacing.lg, borderWidth: 1.5, borderColor: colors.border },
  textInput: { flex: 1, fontSize: font.lg, color: colors.onSurface },
  stickyBottom: { position: "absolute", left: 0, right: 0, bottom: 0, padding: spacing.lg, paddingBottom: Platform.OS === "ios" ? 34 : spacing.lg, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  cta: { height: 64, borderRadius: radius.md, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: spacing.md, ...shadow.strong },
  ctaDisabled: { opacity: 0.4 },
  ctaTxt: { color: "#fff", fontSize: font.xl, fontWeight: "900" },
  modalBg: { flex: 1, backgroundColor: "#0007", justifyContent: "flex-end" },
  modalCard: { backgroundColor: colors.surfaceSecondary, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: spacing.xl, paddingBottom: spacing.xxxl },
  modalTitle: { fontSize: font.xl, fontWeight: "800", marginBottom: spacing.lg, color: colors.onSurface },
  modalItem: { paddingVertical: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.divider },
  modalItemTxt: { fontSize: font.lg, color: colors.onSurface, fontWeight: "600" },
});
