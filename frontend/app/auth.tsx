import React, { useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors, spacing, radius, font, shadow, heroGradient, BUSINESS_TYPES } from "@/src/theme";
import { useAuth } from "@/src/auth-context";

export default function AuthScreen() {
  const { signIn, signUp, user } = useAuth();
  const router = useRouter();
  useEffect(() => { if (user) router.replace("/(tabs)/home"); }, [user, router]);

  const [mode, setMode] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [shop, setShop] = useState("");
  const [businessType, setBusinessType] = useState("fashion");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setErr(null);
    if (!phone || phone.trim().length < 10) { setErr("Sahi 10-digit phone number daalein"); return; }
    if (mode === "register" && (!name.trim() || !shop.trim())) {
      setErr("Naam aur dukaan ka naam zaroori hai"); return;
    }
    try {
      setBusy(true);
      if (mode === "login") await signIn(phone.trim());
      else await signUp(name.trim(), phone.trim(), shop.trim(), businessType);
    } catch (e: any) {
      setErr(e.message || "Kuch galat ho gaya");
    } finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top"]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: spacing.xxxl }} keyboardShouldPersistTaps="handled">
          <LinearGradient colors={heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View style={styles.logoWrap}><Ionicons name="sparkles" size={28} color={colors.brand} /></View>
            <Text style={styles.brand}>DUKANDAR AD MAKER</Text>
            <Text style={styles.title}>AI Studio for{"\n"}Every Business</Text>
            <Text style={styles.subtitle}>Product ki photo do, AI professional{"\n"}ad bana deta hai — 30 second mein</Text>
          </LinearGradient>

          <View style={styles.card}>
            <View style={styles.toggle}>
              <Pressable testID="auth-tab-register" onPress={() => setMode("register")} style={[styles.toggleBtn, mode === "register" && styles.toggleActive]}>
                <Text style={[styles.toggleTxt, mode === "register" && styles.toggleTxtActive]}>Sign Up</Text>
              </Pressable>
              <Pressable testID="auth-tab-login" onPress={() => setMode("login")} style={[styles.toggleBtn, mode === "login" && styles.toggleActive]}>
                <Text style={[styles.toggleTxt, mode === "login" && styles.toggleTxtActive]}>Login</Text>
              </Pressable>
            </View>

            {mode === "register" && (
              <>
                <Field icon="person" label="Aapka Naam" value={name} onChange={setName} testID="auth-name" placeholder="Rajesh Kumar" />
                <Field icon="storefront" label="Dukaan ka Naam" value={shop} onChange={setShop} testID="auth-shop" placeholder="Rajesh Store" />
                <Text style={styles.label}>Aapka Business Type</Text>
                <View style={styles.bizGrid}>
                  {BUSINESS_TYPES.map(b => {
                    const active = businessType === b.key;
                    return (
                      <Pressable
                        key={b.key}
                        testID={`biz-${b.key}`}
                        onPress={() => setBusinessType(b.key)}
                        style={[styles.bizChip, active && { backgroundColor: b.color, borderColor: b.color }]}
                      >
                        <Ionicons name={b.icon as any} size={22} color={active ? "#fff" : b.color} />
                        <Text style={[styles.bizTxt, active && { color: "#fff" }]}>{b.labelHindi}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}
            <Field icon="call" label="Phone Number" value={phone} onChange={setPhone} testID="auth-phone" placeholder="9876543210" keyboardType="phone-pad" />

            {err && <Text style={styles.err} testID="auth-error">{err}</Text>}

            <Pressable testID="auth-submit" onPress={submit} disabled={busy} style={[styles.cta, busy && { opacity: 0.6 }]}>
              {busy ? <ActivityIndicator color="#fff" /> : (
                <>
                  <Text style={styles.ctaTxt}>{mode === "register" ? "Shuru Karein" : "Login Karein"}</Text>
                  <Ionicons name="arrow-forward" size={22} color="#fff" />
                </>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ icon, label, value, onChange, testID, placeholder, keyboardType }: any) {
  return (
    <View style={{ marginTop: spacing.lg }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.input}>
        <Ionicons name={icon} size={20} color={colors.brand} />
        <TextInput
          testID={testID}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor="#9CA3AF"
          keyboardType={keyboardType}
          style={styles.inputTxt}
          autoCapitalize="none"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.xxxl, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, alignItems: "flex-start" },
  logoWrap: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  brand: { color: "#FFFFFFCC", fontSize: font.sm, letterSpacing: 2.5, fontWeight: "800" },
  title: { color: "#fff", fontSize: 36, fontWeight: "900", marginTop: spacing.xs, lineHeight: 40 },
  subtitle: { color: "#FFFFFFDD", fontSize: font.lg, marginTop: spacing.md, lineHeight: 22 },
  card: { margin: spacing.lg, marginTop: -spacing.xl, padding: spacing.xl, backgroundColor: colors.surfaceSecondary, borderRadius: radius.xl, ...shadow.card },
  toggle: { flexDirection: "row", backgroundColor: colors.surfaceTertiary, borderRadius: radius.pill, padding: 4 },
  toggleBtn: { flex: 1, paddingVertical: spacing.md, borderRadius: radius.pill, alignItems: "center" },
  toggleActive: { backgroundColor: colors.brand },
  toggleTxt: { color: colors.onSurface, fontWeight: "700", fontSize: font.base },
  toggleTxtActive: { color: "#fff" },
  label: { fontSize: font.sm, color: colors.muted, fontWeight: "700", marginBottom: spacing.xs, marginTop: spacing.lg, letterSpacing: 0.5 },
  input: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.lg, height: 56, backgroundColor: colors.surface },
  inputTxt: { flex: 1, fontSize: font.lg, color: colors.onSurface },
  bizGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  bizChip: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, height: 44, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  bizTxt: { fontWeight: "700", color: colors.onSurface, fontSize: font.sm },
  err: { color: colors.error, marginTop: spacing.md, fontWeight: "600" },
  cta: { marginTop: spacing.xl, backgroundColor: colors.brand, borderRadius: radius.md, height: 60, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.md, ...shadow.strong },
  ctaTxt: { color: "#fff", fontSize: font.xl, fontWeight: "800" },
});
