import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, FlatList, Pressable, RefreshControl, ActivityIndicator, Alert, Share } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { colors, spacing, radius, font, shadow } from "@/src/theme";
import { AdT, api, fileUrl } from "@/src/api";

export default function AdsScreen() {
  const router = useRouter();
  const [ads, setAds] = useState<AdT[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tokens, setTokens] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const r = await api.listAds();
      setAds(r.ads);
      // Batch fetch tokens
      const t: Record<string, string> = {};
      await Promise.all(r.ads.map(async a => {
        try { const x = await api.fileToken(a.generated_image_path); t[a.generated_image_path] = x.token; } catch {}
      }));
      setTokens(t);
    } catch (e: any) {
      console.log(e.message);
    } finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const del = async (id: string) => {
    Alert.alert("Delete Ad?", "Sure?", [
      { text: "Cancel" },
      { text: "Delete", style: "destructive", onPress: async () => { await api.deleteAd(id); load(); } },
    ]);
  };

  const share = async (ad: AdT) => {
    try {
      const url = tokens[ad.generated_image_path] ? fileUrl(ad.generated_image_path, tokens[ad.generated_image_path]) : "";
      const msg = `${ad.shop_name}\n${ad.tagline || `New ${ad.category} arrived!`}${ad.price ? `\n${ad.price}` : ""}\nSizes: ${ad.sizes.join(", ")}\n${url}`;
      await Share.share({ message: msg, url });
    } catch (e: any) {
      Alert.alert("Share failed", e.message);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="ads-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Mere Ads</Text>
        <Text style={styles.sub}>{ads.length} ads banaye</Text>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={colors.brand} /></View>
      ) : ads.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="images-outline" size={72} color={colors.borderStrong} />
          <Text style={styles.emptyTitle}>Abhi tak koi ad nahi banaya</Text>
          <Text style={styles.emptySub}>Naya ad banane ke liye Home par jaayen</Text>
          <Pressable testID="empty-cta" style={styles.emptyCta} onPress={() => router.push("/(tabs)/home")}>
            <Ionicons name="add-circle" size={22} color="#fff" />
            <Text style={styles.emptyCtaTxt}>Naya Ad Banao</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          testID="ads-list"
          data={ads}
          keyExtractor={a => a.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: 40, gap: spacing.lg }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.brand} />}
          renderItem={({ item }) => (
            <Pressable style={styles.card} testID={`ad-card-${item.id}`} onPress={() => router.push({ pathname: "/ad-result", params: { adId: item.id, path: item.generated_image_path, tagline: item.tagline, price: item.price, shop: item.shop_name, lang: item.voiceover_lang } })}>
              {tokens[item.generated_image_path] ? (
                <Image source={{ uri: fileUrl(item.generated_image_path, tokens[item.generated_image_path]) }} style={styles.thumb} contentFit="cover" />
              ) : (
                <View style={[styles.thumb, { alignItems: "center", justifyContent: "center" }]}><ActivityIndicator color={colors.brand} /></View>
              )}
              {item.video_path && (
                <View style={styles.videoBadge} testID={`video-badge-${item.id}`}>
                  <Ionicons name="film" size={14} color="#fff" />
                  <Text style={styles.videoBadgeTxt}>VIDEO</Text>
                </View>
              )}
              <View style={styles.cardBody}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={styles.cardCat}>{item.category} · {item.fabric}</Text>
                  <Pressable testID={`delete-ad-${item.id}`} onPress={() => del(item.id)}>
                    <Ionicons name="trash-outline" size={20} color={colors.error} />
                  </Pressable>
                </View>
                {!!item.tagline && <Text style={styles.cardTag}>{item.tagline}</Text>}
                {!!item.price && <Text style={styles.cardPrice}>{item.price}</Text>}
                <Text style={styles.cardSizes}>Sizes: {item.sizes.join(", ")}</Text>
                <Pressable testID={`share-ad-${item.id}`} style={styles.shareBtn} onPress={() => share(item)}>
                  <Ionicons name="logo-whatsapp" size={22} color="#fff" />
                  <Text style={styles.shareTxt}>WhatsApp par Share karein</Text>
                </Pressable>
              </View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  title: { fontSize: 30, fontWeight: "900", color: colors.onSurface },
  sub: { color: colors.muted, fontSize: font.sm, marginTop: 2 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md },
  emptyTitle: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface, marginTop: spacing.md },
  emptySub: { color: colors.muted, textAlign: "center" },
  emptyCta: { marginTop: spacing.lg, backgroundColor: colors.brand, paddingHorizontal: spacing.xl, height: 52, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", gap: spacing.sm, ...shadow.card },
  emptyCtaTxt: { color: "#fff", fontWeight: "800", fontSize: font.lg },
  card: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, overflow: "hidden", ...shadow.card },
  thumb: { width: "100%", height: 320, backgroundColor: colors.surfaceTertiary },
  cardBody: { padding: spacing.lg, gap: spacing.xs },
  cardCat: { color: colors.brand, fontWeight: "800", fontSize: font.sm, letterSpacing: 1 },
  cardTag: { color: colors.onSurface, fontSize: font.lg, fontWeight: "700" },
  cardPrice: { color: colors.brandSecondary, fontSize: font.xl, fontWeight: "900" },
  cardSizes: { color: colors.muted, fontSize: font.sm },
  shareBtn: { marginTop: spacing.md, height: 56, borderRadius: radius.md, backgroundColor: colors.success, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.md },
  shareTxt: { color: "#fff", fontWeight: "800", fontSize: font.lg },
  videoBadge: { position: "absolute", top: spacing.md, left: spacing.md, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#EC4899", paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.pill },
  videoBadgeTxt: { color: "#fff", fontWeight: "900", fontSize: 10, letterSpacing: 1 },
});
