import { Redirect } from "expo-router";
import { useAuth } from "../src/auth";
import { View, ActivityIndicator, StyleSheet } from "react-native";

export default function Index() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <View style={styles.c}>
        <ActivityIndicator color="#fafafa" />
      </View>
    );
  }
  return <Redirect href={user ? "/(app)" : "/login"} />;
}

const styles = StyleSheet.create({
  c: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#09090b" },
});
