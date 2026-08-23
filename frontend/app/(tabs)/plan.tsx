import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing, radius, font, shadow } from "@/src/theme";
import { api, Entitlement } from "@/src/api";
import { useAuth } from "@/src/auth-context";

export default function PlanScreen() {
  const { entitlement, refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [ent, setEnt] = useState<Entitlement | null>(entitlement);

  useEffect(() => { setEnt(entitlement); }, [entitlement]);

  const subscribe = async () => {
    Alert.alert(
      "Payment (Demo)",
      "MVP mein Razorpay mock hai. Production mein Razorpay checkout khulega ₹2000/month ke liye.\n\nContinue with mock activation?",
      [
        { text: "Cancel" },
        { text: "Activate", onPress: async () => {
          try {
            setBusy(true);
            const r = await api.mockSubscribe();
            setEnt(r.entitlement);
            await refresh();
          } catch (e: any) { Alert.alert("Error", e.message); }
          finally { setBusy(false); }
        }},
      ]
    );
  };

  const used = ent?.ads_used ?? 0;
  const limit = ent?.ads_limit ?? 0;
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  const isStarter = ent?.plan === "starter";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="plan-screen">
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 100 }}>
        <Text style={styles.title}>Subscription Plan</Text>
        <Text style={styles.sub}>Aapki current membership</Text>

        <LinearGradient colors={isStarter ? [colors.brand, colors.brandSecondary] : ["#2A2A2A", "#4A4A4A"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.currentCard}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
            <View>
              <Text style={styles.currentKicker}>{isStarter ? "STARTER PLAN" : "FREE TRIAL"}</Text>
              <Text style={styles.currentAmount}>{isStarter ? "₹2000" : "Free"}<Text style={styles.currentAmountSuf}>{isStarter ? "/month" : ""}</Text></Text>
            </View>
            <View style={styles.badge}><Ionicons name={isStarter ? "diamond" : "flash"} size={18} color="#fff" /></View>
          </View>

          <View style={styles.usageWrap}>
            <View style={styles.usageBar}><View style={[styles.usageFill, { width: `${pct}%` }]} /></View>
            <Text style={styles.usageTxt}>{used} / {limit} ads used is month</Text>
          </View>
          {ent?.next_billing_at && (
            <Text style={styles.nextBill}>Next billing: {new Date(ent.next_billing_at).toLocaleDateString("en-IN")}</Text>
          )}
        </LinearGradient>

        {!isStarter && (
          <>
            <Text style={styles.h2}>Upgrade to Starter</Text>
            <View style={styles.planCard}>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: spacing.xs }}>
                <Text style={styles.priceBig}>₹2000</Text>
                <Text style={styles.priceSuf}>/month</Text>
              </View>
              <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
                <Benefit t="100 AI Ads per month" />
                <Benefit t="High-quality AI Indian models" />
                <Benefit t="Hindi / Urdu / English voiceover" />
                <Benefit t="Voice command Hindi mein" />
                <Benefit t="Priority WhatsApp share" />
                <Benefit t="30-second ad generation" />
              </View>
              <Pressable testID="subscribe-btn" onPress={subscribe} disabled={busy} style={[styles.cta, busy && { opacity: 0.6 }]}>
                {busy ? <ActivityIndicator color="#fff" /> : (
                  <>
                    <Ionicons name="rocket" size={22} color="#fff" />
                    <Text style={styles.ctaTxt}>Starter Plan Lein</Text>
                  </>
                )}
              </Pressable>
              <Text style={styles.mockNote}>Note: Razorpay integration MOCKED for MVP. Production mein secure Razorpay checkout hoga.</Text>
            </View>
          </>
        )}

        {isStarter && (
          <View style={styles.thanksCard}>
            <Ionicons name="checkmark-circle" size={44} color={colors.success} />
            <Text style={styles.thanksTitle}>Aap Starter Member Hain</Text>
            <Text style={styles.thanksSub}>Ad banate rahein aur apni sales badhayein!</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Benefit({ t }: { t: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
      <Ionicons name="checkmark-circle" size={22} color={colors.success} />
      <Text style={{ fontSize: font.lg, color: colors.onSurface, fontWeight: "600" }}>{t}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  title: { fontSize: 30, fontWeight: "900", color: colors.onSurface },
  sub: { color: colors.muted, marginTop: 2, marginBottom: spacing.xl },
  currentCard: { borderRadius: radius.lg, padding: spacing.xl, ...shadow.strong },
  currentKicker: { color: "#FFFFFFCC", fontSize: 11, fontWeight: "800", letterSpacing: 2 },
  currentAmount: { color: "#fff", fontSize: 44, fontWeight: "900", marginTop: 4 },
  currentAmountSuf: { fontSize: font.lg, fontWeight: "600" },
  badge: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFFFFF22", alignItems: "center", justifyContent: "center" },
  usageWrap: { marginTop: spacing.xl },
  usageBar: { height: 10, backgroundColor: "#FFFFFF22", borderRadius: 5, overflow: "hidden" },
  usageFill: { height: "100%", backgroundColor: colors.brandTertiary },
  usageTxt: { color: "#FFFFFFDD", marginTop: spacing.sm, fontWeight: "700" },
  nextBill: { color: "#FFFFFFAA", marginTop: spacing.md, fontSize: font.sm },
  h2: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface, marginTop: spacing.xl, marginBottom: spacing.md },
  planCard: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, padding: spacing.xl, borderWidth: 2, borderColor: colors.brand, ...shadow.card },
  priceBig: { fontSize: 40, fontWeight: "900", color: colors.brand },
  priceSuf: { fontSize: font.lg, color: colors.muted, fontWeight: "700" },
  cta: { marginTop: spacing.xl, height: 60, borderRadius: radius.md, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: spacing.md, ...shadow.strong },
  ctaTxt: { color: "#fff", fontSize: font.xl, fontWeight: "900" },
  mockNote: { color: colors.warning, fontSize: font.sm, marginTop: spacing.md, textAlign: "center", fontWeight: "600" },
  thanksCard: { alignItems: "center", padding: spacing.xl, backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, marginTop: spacing.lg, gap: spacing.sm, ...shadow.card },
  thanksTitle: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  thanksSub: { color: colors.muted },
});
