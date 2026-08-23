import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, Alert, Share } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";

import { colors, spacing, radius, font, shadow } from "@/src/theme";
import { api, fileUrl } from "@/src/api";

export default function AdResultScreen() {
  const params = useLocalSearchParams<{ adId: string; path: string; tagline?: string; price?: string; shop?: string; lang?: string }>();
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [ttsUrl, setTtsUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const playerRef = useRef<any>(null);

  const genPath = String(params.path || "");
  const tagline = String(params.tagline || "");
  const price = String(params.price || "");
  const shop = String(params.shop || "");
  const lang = String(params.lang || "hindi");

  useEffect(() => {
    (async () => {
      try {
        const r = await api.fileToken(genPath);
        setToken(r.token);
      } catch (e: any) { Alert.alert("Error", e.message); }
    })();
    (async () => { try { await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }); } catch {} })();
    return () => { try { playerRef.current?.remove?.(); } catch {} };
  }, [genPath]);

  const voiceoverScript = useMemo(() => {
    const base = shop || "Hamari dukaan";
    const t = tagline || "Naya collection aa gaya hai";
    const p = price ? ` Sirf ${price}.` : "";
    if (lang === "urdu") return `${base} mein khushamdeed. ${t}.${p} Aaj hi tashreef laayein!`;
    if (lang === "english") return `Welcome to ${base}. ${t}.${p} Visit us today for the best deals!`;
    return `${base} mein aapka swagat hai. ${t}.${p} Aaj hi khareedne aayen!`;
  }, [shop, tagline, price, lang]);

  const genVoiceover = async () => {
    try {
      setBusy(true);
      const r = await api.tts(voiceoverScript, lang);
      setTtsUrl(fileUrl(r.path, r.token));
    } catch (e: any) { Alert.alert("Voiceover error", e.message); }
    finally { setBusy(false); }
  };

  const togglePlay = async () => {
    try {
      if (!ttsUrl) return;
      if (!playerRef.current) {
        playerRef.current = createAudioPlayer({ uri: ttsUrl });
        playerRef.current.addListener("playbackStatusUpdate", (s: any) => {
          if (s?.didJustFinish) { setPlaying(false); playerRef.current?.seekTo?.(0); }
        });
      }
      if (playing) { playerRef.current.pause(); setPlaying(false); }
      else { playerRef.current.play(); setPlaying(true); }
    } catch (e: any) { Alert.alert("Play error", e.message); }
  };

  const doShare = async () => {
    try {
      const url = token ? fileUrl(genPath, token) : "";
      const msg = `${shop}\n${tagline || "New collection!"}${price ? `\n${price}` : ""}\n${url}`;
      await Share.share({ message: msg, url });
    } catch (e: any) { Alert.alert("Share", e.message); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="ad-result-screen">
      <View style={styles.header}>
        <Pressable testID="close-btn" onPress={() => router.replace("/(tabs)/ads")} style={styles.iconBtn}>
          <Ionicons name="close" size={26} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.title}>Aapka Ad Tayyar Hai!</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40 }}>
        <View style={styles.imgCard}>
          {token ? (
            <Image source={{ uri: fileUrl(genPath, token) }} style={styles.img} contentFit="cover" />
          ) : (
            <View style={styles.imgLoading}><ActivityIndicator size="large" color={colors.brand} /></View>
          )}
          <View style={styles.overlay}>
            {!!shop && <Text style={styles.overlayShop}>{shop}</Text>}
            {!!tagline && <Text style={styles.overlayTag}>{tagline}</Text>}
            {!!price && <Text style={styles.overlayPrice}>{price}</Text>}
          </View>
        </View>

        <View style={styles.voiceCard}>
          <Ionicons name="volume-high" size={26} color={colors.brand} />
          <View style={{ flex: 1 }}>
            <Text style={styles.voiceTitle}>Voiceover ({lang})</Text>
            <Text style={styles.voiceSub} numberOfLines={2}>{voiceoverScript}</Text>
          </View>
          {!ttsUrl ? (
            <Pressable testID="gen-voiceover" onPress={genVoiceover} disabled={busy} style={styles.voiceBtn}>
              {busy ? <ActivityIndicator color="#fff" /> : <Ionicons name="sparkles" size={20} color="#fff" />}
            </Pressable>
          ) : (
            <Pressable testID="play-voiceover" onPress={togglePlay} style={styles.voiceBtn}>
              <Ionicons name={playing ? "pause" : "play"} size={22} color="#fff" />
            </Pressable>
          )}
        </View>

        <Pressable testID="share-result-btn" onPress={doShare} style={styles.shareBtn}>
          <Ionicons name="logo-whatsapp" size={24} color="#fff" />
          <Text style={styles.shareTxt}>WhatsApp par Share Karein</Text>
        </Pressable>
        <Pressable testID="go-ads-btn" onPress={() => router.replace("/(tabs)/ads")} style={styles.secondaryBtn}>
          <Ionicons name="images" size={20} color={colors.brand} />
          <Text style={styles.secondaryTxt}>Sab Ads Dekhein</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceTertiary },
  title: { fontSize: font.xl, fontWeight: "900", color: colors.onSurface },
  imgCard: { borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surfaceTertiary, ...shadow.strong },
  img: { width: "100%", height: 460 },
  imgLoading: { height: 460, alignItems: "center", justifyContent: "center" },
  overlay: { position: "absolute", left: 0, right: 0, bottom: 0, padding: spacing.lg, backgroundColor: "#000A" },
  overlayShop: { color: colors.brandTertiary, fontWeight: "900", fontSize: font.lg, letterSpacing: 1 },
  overlayTag: { color: "#fff", fontSize: font.xl, fontWeight: "800", marginTop: 4 },
  overlayPrice: { color: colors.brandTertiary, fontSize: font.xxl, fontWeight: "900", marginTop: 4 },
  voiceCard: { marginTop: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, ...shadow.card },
  voiceTitle: { fontWeight: "800", fontSize: font.base, color: colors.onSurface },
  voiceSub: { color: colors.muted, fontSize: font.sm, marginTop: 2 },
  voiceBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  shareBtn: { marginTop: spacing.lg, height: 60, borderRadius: radius.md, backgroundColor: colors.success, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.md, ...shadow.strong },
  shareTxt: { color: "#fff", fontSize: font.lg, fontWeight: "800" },
  secondaryBtn: { marginTop: spacing.md, height: 52, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.brand, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
  secondaryTxt: { color: colors.brand, fontWeight: "800", fontSize: font.lg },
});
