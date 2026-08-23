import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, Share, Modal, Dimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { useVideoPlayer, VideoView } from "expo-video";

import { colors, spacing, radius, font, shadow, heroGradient } from "@/src/theme";
import { api, fileUrl, VideoJob } from "@/src/api";

type TemplateKey = "modern" | "festive" | "elegant";
const TEMPLATES: { key: TemplateKey; label: string; sub: string }[] = [
  { key: "modern", label: "Modern Minimal", sub: "Clean, gradient text" },
  { key: "festive", label: "Bold Festive", sub: "Shop badge + price sticker" },
  { key: "elegant", label: "Elegant Premium", sub: "Film-poster style" },
];

export default function AdResultScreen() {
  const params = useLocalSearchParams<{ adId: string; path: string; tagline?: string; price?: string; shop?: string; lang?: string }>();
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [ttsUrl, setTtsUrl] = useState<string | null>(null);
  const [ttsBusy, setTtsBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [template, setTemplate] = useState<TemplateKey>("modern");
  const [tplPickerOpen, setTplPickerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Video state
  const [videoJob, setVideoJob] = useState<VideoJob | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoStarting, setVideoStarting] = useState(false);
  const pollRef = useRef<any>(null);
  const playerRef = useRef<any>(null);

  const adId = String(params.adId || "");
  const genPath = String(params.path || "");
  const tagline = String(params.tagline || "");
  const price = String(params.price || "");
  const shop = String(params.shop || "");
  const lang = String(params.lang || "hindi");

  const showToast = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3500); };

  useEffect(() => {
    (async () => {
      try { const r = await api.fileToken(genPath); setToken(r.token); } catch (e: any) { showToast(e.message); }
    })();
    (async () => { try { await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }); } catch {} })();
    return () => {
      try { playerRef.current?.remove?.(); } catch {}
      if (pollRef.current) clearInterval(pollRef.current);
    };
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
      setTtsBusy(true);
      const r = await api.tts(voiceoverScript, lang);
      setTtsUrl(fileUrl(r.path, r.token));
    } catch (e: any) { showToast(e.message); }
    finally { setTtsBusy(false); }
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
    } catch (e: any) { showToast(e.message); }
  };

  // ---- Video generation ----
  const startVideo = async () => {
    if (videoStarting || (videoJob && ["queued", "generating"].includes(videoJob.status))) return;
    try {
      setVideoStarting(true);
      const r = await api.startVideo(adId);
      setVideoJob(r.job);
      if (r.job.status === "completed" && r.job.video_path) {
        // already done
        const tok = r.job.token || (await api.fileToken(r.job.video_path)).token;
        setVideoUrl(fileUrl(r.job.video_path, tok));
      } else {
        // start polling
        pollRef.current && clearInterval(pollRef.current);
        pollRef.current = setInterval(async () => {
          try {
            const p = await api.getVideoJob(r.job.id);
            setVideoJob(p.job);
            if (p.job.status === "completed" && p.job.video_path) {
              clearInterval(pollRef.current);
              const tok = p.job.token || (await api.fileToken(p.job.video_path)).token;
              setVideoUrl(fileUrl(p.job.video_path, tok));
              showToast("Video ready!");
            } else if (p.job.status === "failed") {
              clearInterval(pollRef.current);
              showToast(p.job.error || "Video generation failed");
            }
          } catch (e: any) { /* keep polling */ }
        }, 10000);
      }
    } catch (e: any) { showToast(e.message); }
    finally { setVideoStarting(false); }
  };

  const videoPlayer = useVideoPlayer(videoUrl ?? "", (p) => { if (videoUrl) { p.loop = true; } });

  const doShare = async () => {
    try {
      const url = videoUrl || (token ? fileUrl(genPath, token) : "");
      const msg = `${shop}\n${tagline || "New collection!"}${price ? `\n${price}` : ""}\n${url}`;
      await Share.share({ message: msg, url });
    } catch (e: any) { showToast(e.message); }
  };

  const isGenerating = videoJob && ["queued", "generating"].includes(videoJob.status);
  const tpl = TEMPLATES.find(t => t.key === template)!;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="ad-result-screen">
      <View style={styles.header}>
        <Pressable testID="close-btn" onPress={() => router.replace("/(tabs)/ads")} style={styles.iconBtn}>
          <Ionicons name="close" size={24} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.title}>Aapka Ad Tayyar Hai!</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}>
        {/* Preview with template overlay */}
        <View style={styles.imgCard} testID="ad-preview">
          {videoUrl ? (
            <VideoView player={videoPlayer} style={styles.media} nativeControls={false} contentFit="cover" allowsFullscreen />
          ) : token ? (
            <Image source={{ uri: fileUrl(genPath, token) }} style={styles.media} contentFit="cover" />
          ) : (
            <View style={styles.mediaLoading}><ActivityIndicator size="large" color={colors.brand} /></View>
          )}
          <TemplateOverlay template={template} shop={shop} tagline={tagline} price={price} />
          {videoUrl && (
            <Pressable
              testID="video-toggle-play"
              onPress={() => { if (videoPlayer.playing) videoPlayer.pause(); else videoPlayer.play(); }}
              style={styles.videoPlayOverlay}
            >
              <Ionicons name={videoPlayer?.playing ? "pause-circle" : "play-circle"} size={72} color="#FFFFFFDD" />
            </Pressable>
          )}
        </View>

        {/* Template picker */}
        <Pressable testID="template-picker" onPress={() => setTplPickerOpen(true)} style={styles.rowCard}>
          <View style={[styles.rowIcon, { backgroundColor: "#EEF2FF" }]}><Ionicons name="color-palette" size={22} color={colors.brand} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowKicker}>TEMPLATE STYLE</Text>
            <Text style={styles.rowTitle}>{tpl.label}</Text>
            <Text style={styles.rowSub}>{tpl.sub}</Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.muted} />
        </Pressable>

        {/* Video Banao */}
        {!videoUrl && (
          <Pressable
            testID="video-banao-btn"
            onPress={startVideo}
            disabled={!!isGenerating || videoStarting}
            style={styles.videoCta}
          >
            <LinearGradient colors={heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.videoCtaGrad}>
              {videoStarting ? (
                <><ActivityIndicator color="#fff" /><Text style={styles.videoCtaTxt}>Starting...</Text></>
              ) : isGenerating ? (
                <>
                  <ActivityIndicator color="#fff" />
                  <View>
                    <Text style={styles.videoCtaTxt}>Video ban raha hai... 60-120 sec</Text>
                    <Text style={styles.videoCtaSub}>Aap intezaar karein ya baad mein dekhein</Text>
                  </View>
                </>
              ) : (
                <>
                  <Ionicons name="film" size={26} color="#fff" />
                  <View>
                    <Text style={styles.videoCtaTxt}>Video Banao (TV Ad Style)</Text>
                    <Text style={styles.videoCtaSub}>Sora 2 · Indian model bolta hua · 4 sec</Text>
                  </View>
                </>
              )}
            </LinearGradient>
          </Pressable>
        )}

        {/* Voiceover */}
        <View style={styles.voiceCard}>
          <Ionicons name="volume-high" size={24} color={colors.brand} />
          <View style={{ flex: 1 }}>
            <Text style={styles.voiceTitle}>Voiceover ({lang})</Text>
            <Text style={styles.voiceSub} numberOfLines={2}>{voiceoverScript}</Text>
          </View>
          {!ttsUrl ? (
            <Pressable testID="gen-voiceover" onPress={genVoiceover} disabled={ttsBusy} style={styles.voiceBtn}>
              {ttsBusy ? <ActivityIndicator color="#fff" /> : <Ionicons name="sparkles" size={20} color="#fff" />}
            </Pressable>
          ) : (
            <Pressable testID="play-voiceover" onPress={togglePlay} style={styles.voiceBtn}>
              <Ionicons name={playing ? "pause" : "play"} size={22} color="#fff" />
            </Pressable>
          )}
        </View>

        {/* Share */}
        <Pressable testID="share-result-btn" onPress={doShare} style={styles.shareBtn}>
          <Ionicons name="logo-whatsapp" size={24} color="#fff" />
          <Text style={styles.shareTxt}>{videoUrl ? "Video WhatsApp par Share" : "WhatsApp par Share"}</Text>
        </Pressable>
        <Pressable testID="go-ads-btn" onPress={() => router.replace("/(tabs)/ads")} style={styles.secondaryBtn}>
          <Ionicons name="images" size={20} color={colors.brand} />
          <Text style={styles.secondaryTxt}>Sab Ads Dekhein</Text>
        </Pressable>
      </ScrollView>

      {toast && (
        <View style={styles.toast} testID="toast">
          <Ionicons name="information-circle" size={20} color="#fff" />
          <Text style={styles.toastTxt}>{toast}</Text>
        </View>
      )}

      {/* Template picker modal */}
      <Modal transparent visible={tplPickerOpen} animationType="fade" onRequestClose={() => setTplPickerOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setTplPickerOpen(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Template Style</Text>
            {TEMPLATES.map(t => (
              <Pressable
                key={t.key}
                testID={`tpl-${t.key}`}
                onPress={() => { setTemplate(t.key); setTplPickerOpen(false); }}
                style={[styles.tplRow, template === t.key && styles.tplRowActive]}
              >
                <View style={styles.tplPreview}><TemplatePreviewMini template={t.key} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.tplLbl}>{t.label}</Text>
                  <Text style={styles.tplSub}>{t.sub}</Text>
                </View>
                {template === t.key && <Ionicons name="checkmark-circle" size={22} color={colors.brand} />}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

// ---------- Template overlay component ----------

function TemplateOverlay({ template, shop, tagline, price }: { template: TemplateKey; shop: string; tagline: string; price: string }) {
  if (template === "modern") {
    return (
      <>
        <LinearGradient colors={["transparent", "#00000000", "#000000CC"]} style={styles.gradModern} />
        <View style={styles.modernContent}>
          {!!shop && <Text style={styles.modernShop}>{shop.toUpperCase()}</Text>}
          {!!tagline && <Text style={styles.modernTag}>{tagline}</Text>}
          {!!price && (
            <View style={styles.modernPriceRow}>
              <Text style={styles.modernPrice}>{price}</Text>
              <View style={styles.modernDot} />
              <Text style={styles.modernShopSmall}>Visit us today</Text>
            </View>
          )}
        </View>
      </>
    );
  }
  if (template === "festive") {
    return (
      <>
        {/* Shop badge top-left */}
        {!!shop && (
          <View style={styles.festiveBadge}>
            <Text style={styles.festiveBadgeTxt}>{shop}</Text>
          </View>
        )}
        {/* Price sticker top-right */}
        {!!price && (
          <View style={styles.priceSticker}>
            <Text style={styles.priceStickerTop}>ONLY</Text>
            <Text style={styles.priceStickerVal}>{price}</Text>
          </View>
        )}
        {/* Bottom festive banner */}
        {!!tagline && (
          <LinearGradient colors={["#F59E0B", "#EC4899"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.festiveBanner}>
            <Text style={styles.festiveTag}>✨ {tagline} ✨</Text>
          </LinearGradient>
        )}
      </>
    );
  }
  // elegant
  return (
    <>
      <LinearGradient colors={["#00000099", "#00000000", "#00000000", "#000000EE"]} style={styles.gradElegant} />
      {!!shop && (
        <View style={styles.elegantTop}>
          <View style={styles.elegantDivider} />
          <Text style={styles.elegantShop}>{shop.toUpperCase()}</Text>
          <View style={styles.elegantDivider} />
        </View>
      )}
      <View style={styles.elegantBottom}>
        {!!tagline && <Text style={styles.elegantTag} numberOfLines={2}>{tagline}</Text>}
        {!!price && <Text style={styles.elegantPrice}>{price}</Text>}
      </View>
    </>
  );
}

function TemplatePreviewMini({ template }: { template: TemplateKey }) {
  if (template === "modern") return (
    <LinearGradient colors={["#6366F1", "#EC4899"]} style={styles.miniPreview}>
      <View style={styles.miniModernBar} />
      <View style={[styles.miniModernBar, { width: 24, marginTop: 3 }]} />
    </LinearGradient>
  );
  if (template === "festive") return (
    <View style={[styles.miniPreview, { backgroundColor: "#F59E0B" }]}>
      <View style={styles.miniFestiveBadge} />
      <View style={styles.miniFestivePrice} />
    </View>
  );
  return (
    <View style={[styles.miniPreview, { backgroundColor: "#0F172A" }]}>
      <View style={styles.miniElegantBar} />
      <View style={styles.miniElegantBarBot} />
    </View>
  );
}

const { width: SW } = Dimensions.get("window");
const IMG_W = SW - spacing.lg * 2;
const IMG_H = Math.round(IMG_W * 1.4);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceTertiary },
  title: { fontSize: font.xl, fontWeight: "900", color: colors.onSurface },
  imgCard: { width: IMG_W, height: IMG_H, borderRadius: radius.xl, overflow: "hidden", backgroundColor: colors.surfaceTertiary, ...shadow.strong, alignSelf: "center" },
  media: { width: "100%", height: "100%" },
  mediaLoading: { flex: 1, alignItems: "center", justifyContent: "center" },
  videoPlayOverlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },

  // Modern template
  gradModern: { position: "absolute", left: 0, right: 0, bottom: 0, height: "60%" },
  modernContent: { position: "absolute", left: 0, right: 0, bottom: 0, padding: spacing.xl },
  modernShop: { color: "#F59E0B", fontWeight: "900", fontSize: 11, letterSpacing: 3, marginBottom: spacing.sm },
  modernTag: { color: "#fff", fontSize: 26, fontWeight: "800", lineHeight: 30 },
  modernPriceRow: { flexDirection: "row", alignItems: "center", marginTop: spacing.md, gap: spacing.md },
  modernPrice: { color: "#fff", fontSize: 28, fontWeight: "900" },
  modernDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#FFFFFF66" },
  modernShopSmall: { color: "#FFFFFFCC", fontSize: font.base, fontWeight: "600" },

  // Festive template
  festiveBadge: { position: "absolute", top: spacing.lg, left: spacing.lg, backgroundColor: "#EC4899", paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, ...shadow.card },
  festiveBadgeTxt: { color: "#fff", fontWeight: "900", fontSize: font.base, letterSpacing: 0.5 },
  priceSticker: { position: "absolute", top: spacing.lg, right: spacing.lg, backgroundColor: "#F59E0B", width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center", borderWidth: 4, borderColor: "#fff", transform: [{ rotate: "-8deg" }], ...shadow.strong },
  priceStickerTop: { color: "#000", fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  priceStickerVal: { color: "#000", fontSize: font.xl, fontWeight: "900" },
  festiveBanner: { position: "absolute", left: 0, right: 0, bottom: 0, paddingVertical: spacing.lg, alignItems: "center" },
  festiveTag: { color: "#fff", fontSize: font.xl, fontWeight: "900", letterSpacing: 0.5 },

  // Elegant template
  gradElegant: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 },
  elegantTop: { position: "absolute", top: spacing.xl, left: 0, right: 0, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: spacing.md, paddingHorizontal: spacing.xl },
  elegantDivider: { flex: 1, height: 1, backgroundColor: "#FFFFFF88" },
  elegantShop: { color: "#fff", fontSize: font.sm, fontWeight: "800", letterSpacing: 4 },
  elegantBottom: { position: "absolute", left: 0, right: 0, bottom: spacing.xl, alignItems: "center", paddingHorizontal: spacing.xl },
  elegantTag: { color: "#fff", fontSize: 22, fontWeight: "700", fontStyle: "italic", textAlign: "center", marginBottom: spacing.md },
  elegantPrice: { color: "#F59E0B", fontSize: 32, fontWeight: "900", letterSpacing: 1 },

  // Row card
  rowCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border },
  rowIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  rowKicker: { color: colors.muted, fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  rowTitle: { color: colors.onSurface, fontSize: font.lg, fontWeight: "800", marginTop: 2 },
  rowSub: { color: colors.muted, fontSize: font.sm },

  // Video CTA
  videoCta: { marginTop: spacing.lg, borderRadius: radius.lg, overflow: "hidden", ...shadow.strong },
  videoCtaGrad: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, minHeight: 72 },
  videoCtaTxt: { color: "#fff", fontWeight: "900", fontSize: font.lg },
  videoCtaSub: { color: "#FFFFFFDD", fontSize: font.sm, marginTop: 2 },

  // Voiceover
  voiceCard: { marginTop: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  voiceTitle: { fontWeight: "800", fontSize: font.base, color: colors.onSurface },
  voiceSub: { color: colors.muted, fontSize: font.sm, marginTop: 2 },
  voiceBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },

  shareBtn: { marginTop: spacing.lg, height: 60, borderRadius: radius.md, backgroundColor: colors.success, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.md, ...shadow.strong },
  shareTxt: { color: "#fff", fontSize: font.lg, fontWeight: "800" },
  secondaryBtn: { marginTop: spacing.md, height: 52, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.brand, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
  secondaryTxt: { color: colors.brand, fontWeight: "800", fontSize: font.lg },

  toast: { position: "absolute", left: spacing.lg, right: spacing.lg, bottom: 40, flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.onSurface, ...shadow.strong },
  toastTxt: { color: "#fff", fontWeight: "700", flex: 1 },

  // Template picker modal
  modalBg: { flex: 1, backgroundColor: "#0009", justifyContent: "flex-end" },
  modalCard: { backgroundColor: colors.surfaceSecondary, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: spacing.xl, paddingBottom: spacing.xxxl },
  modalTitle: { fontSize: font.xl, fontWeight: "800", marginBottom: spacing.lg, color: colors.onSurface },
  tplRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 2, borderColor: colors.border, marginBottom: spacing.sm },
  tplRowActive: { borderColor: colors.brand, backgroundColor: "#EEF2FF" },
  tplPreview: { width: 54, height: 54, borderRadius: radius.md, overflow: "hidden", backgroundColor: "#F1F5F9" },
  tplLbl: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface },
  tplSub: { fontSize: font.sm, color: colors.muted, marginTop: 2 },

  // Mini previews
  miniPreview: { flex: 1, padding: 6, justifyContent: "flex-end" },
  miniModernBar: { width: 30, height: 3, backgroundColor: "#fff", borderRadius: 2 },
  miniFestiveBadge: { position: "absolute", top: 6, left: 6, width: 18, height: 6, backgroundColor: "#EC4899", borderRadius: 3 },
  miniFestivePrice: { position: "absolute", top: 6, right: 6, width: 12, height: 12, borderRadius: 6, backgroundColor: "#fff" },
  miniElegantBar: { position: "absolute", top: 8, left: 8, right: 8, height: 2, backgroundColor: "#F59E0B" },
  miniElegantBarBot: { position: "absolute", bottom: 8, left: 8, right: 8, height: 2, backgroundColor: "#F59E0B" },
});
