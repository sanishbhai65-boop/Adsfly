import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing, radius, font, shadow, LANGUAGES, BUSINESS_TYPES } from "@/src/theme";
import { useAuth } from "@/src/auth-context";
import { api } from "@/src/api";
import { useRouter } from "expo-router";

export default function ProfileScreen() {
  const { user, signOut, refresh } = useAuth();
  const router = useRouter();
  const [name, setName] = useState(user?.name || "");
  const [shop, setShop] = useState(user?.shop_name || "");
  const [lang, setLang] = useState(user?.voiceover_lang || "hindi");
  const [businessType, setBusinessType] = useState(user?.business_type || "fashion");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(user?.name || "");
    setShop(user?.shop_name || "");
    setLang(user?.voiceover_lang || "hindi");
    setBusinessType(user?.business_type || "fashion");
  }, [user]);

  const save = async () => {
    try {
      setSaving(true);
      await api.updateMe({ name, shop_name: shop, voiceover_lang: lang, business_type: businessType });
      await refresh();
      Alert.alert("Saved", "Profile updated");
    } catch (e: any) { Alert.alert("Error", e.message); }
    finally { setSaving(false); }
  };

  const logout = async () => {
    Alert.alert("Logout?", "Sure?", [
      { text: "Cancel" },
      { text: "Logout", style: "destructive", onPress: async () => { await signOut(); router.replace("/auth"); } },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="profile-screen">
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 100 }}>
        <Text style={styles.title}>Profile</Text>

        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            <Text style={styles.avatarTxt}>{(user?.shop_name || "").charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.shopName}>{user?.shop_name}</Text>
          <Text style={styles.phone}>{user?.phone}</Text>
        </View>

        <Text style={styles.section}>Shop Details</Text>
        <View style={styles.card}>
          <Text style={styles.lbl}>Aapka Naam</Text>
          <TextInput testID="profile-name" value={name} onChangeText={setName} style={styles.input} />
          <Text style={styles.lbl}>Dukaan Naam</Text>
          <TextInput testID="profile-shop" value={shop} onChangeText={setShop} style={styles.input} />
        </View>

        <Text style={styles.section}>Business Type</Text>
        <View style={styles.bizWrap}>
          {BUSINESS_TYPES.map(b => (
            <Pressable
              key={b.key}
              testID={`profile-biz-${b.key}`}
              onPress={() => setBusinessType(b.key)}
              style={[styles.bizChip, businessType === b.key && { backgroundColor: b.color, borderColor: b.color }]}
            >
              <Ionicons name={b.icon as any} size={20} color={businessType === b.key ? "#fff" : b.color} />
              <Text style={[styles.bizTxt, businessType === b.key && { color: "#fff" }]}>{b.labelHindi}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.section}>Voiceover Language</Text>
        <View style={styles.langRow}>
          {LANGUAGES.map(l => (
            <Pressable
              key={l.key}
              testID={`lang-${l.key}`}
              onPress={() => setLang(l.key)}
              style={[styles.langChip, lang === l.key && styles.langChipActive]}
            >
              <Text style={[styles.langTxt, lang === l.key && styles.langTxtActive]}>{l.label}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable testID="save-profile" onPress={save} disabled={saving} style={[styles.cta, saving && { opacity: 0.6 }]}>
          <Ionicons name="save" size={20} color="#fff" />
          <Text style={styles.ctaTxt}>{saving ? "Saving..." : "Save Changes"}</Text>
        </Pressable>

        <Pressable testID="logout-btn" onPress={logout} style={styles.logout}>
          <Ionicons name="log-out-outline" size={22} color={colors.error} />
          <Text style={styles.logoutTxt}>Logout</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  title: { fontSize: 30, fontWeight: "900", color: colors.onSurface, marginBottom: spacing.lg },
  avatarWrap: { alignItems: "center", paddingVertical: spacing.lg },
  avatar: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center", ...shadow.strong },
  avatarTxt: { color: "#fff", fontSize: 42, fontWeight: "900" },
  shopName: { marginTop: spacing.md, fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  phone: { color: colors.muted, fontSize: font.base, marginTop: 4 },
  section: { marginTop: spacing.xl, marginBottom: spacing.sm, color: colors.brand, fontWeight: "800", fontSize: font.sm, letterSpacing: 1 },
  card: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, ...shadow.card },
  lbl: { color: colors.muted, fontSize: font.sm, fontWeight: "600", marginTop: spacing.sm },
  input: { height: 48, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: spacing.md, fontSize: font.lg, color: colors.onSurface, backgroundColor: colors.surface },
  langRow: { flexDirection: "row", gap: spacing.md },
  langChip: { flex: 1, height: 56, borderRadius: radius.md, backgroundColor: colors.surfaceSecondary, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  langChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  langTxt: { color: colors.onSurface, fontWeight: "700", fontSize: font.lg },
  langTxtActive: { color: "#fff" },
  cta: { marginTop: spacing.xl, height: 56, borderRadius: radius.md, backgroundColor: colors.brand, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.md, ...shadow.card },
  ctaTxt: { color: "#fff", fontSize: font.lg, fontWeight: "800" },
  logout: { marginTop: spacing.lg, height: 52, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.error, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
  logoutTxt: { color: colors.error, fontWeight: "800", fontSize: font.lg },
  bizWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  bizChip: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, height: 44, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  bizTxt: { fontWeight: "700", color: colors.onSurface, fontSize: font.sm },
});
