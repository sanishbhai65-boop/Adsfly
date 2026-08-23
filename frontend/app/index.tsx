import { Redirect } from "expo-router";
import { useAuth } from "@/src/auth-context";
import { ActivityIndicator, View } from "react-native";
import { colors } from "@/src/theme";

export default function Index() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }
  return user ? <Redirect href="/(tabs)/home" /> : <Redirect href="/auth" />;
}
