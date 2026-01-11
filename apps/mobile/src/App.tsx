import React, { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, View, Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { NavigationContainerRef } from "@react-navigation/native";
import RootNavigator from "./navigation/RootNavigator";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { OfflineBanner } from "./components/OfflineBanner";
import { useAuthStore } from "./state/authStore";
import { useRunStore } from "./state/runStore";
import { useSettingsStore } from "./state/settingsStore";
import { kernelApi } from "./lib/kernelApi";
import { notificationService, NotificationData } from "./lib/notifications";
import { AppStackParamList } from "./navigation/types";

export default function App() {
  const navigationRef = useRef<NavigationContainerRef<AppStackParamList>>(null);

  const hydrateAuth = useAuthStore((state) => state.hydrateFromStorage);
  const authHydrated = useAuthStore((state) => state.isHydrated);
  const hydrateRuns = useRunStore((state) => state.hydrateFromStorage);
  const runsHydrated = useRunStore((state) => state.isHydrated);
  const loadSettings = useSettingsStore((state) => state.loadSettings);
  const settingsLoaded = useSettingsStore((state) => state.isLoaded);
  const apiEndpoint = useSettingsStore((state) => state.settings.apiEndpoint);
  const notificationsEnabled = useSettingsStore((state) => state.settings.notifications.enabled);

  // Initialize stores on mount
  useEffect(() => {
    void hydrateAuth();
    void hydrateRuns();
    void loadSettings();
  }, [hydrateAuth, hydrateRuns, loadSettings]);

  // Update API client when settings are loaded
  useEffect(() => {
    if (settingsLoaded && apiEndpoint) {
      kernelApi.setBaseUrl(apiEndpoint);
    }
  }, [settingsLoaded, apiEndpoint]);

  // Initialize notifications
  useEffect(() => {
    const initNotifications = async () => {
      await notificationService.initialize();

      if (notificationsEnabled) {
        await notificationService.requestPermissions();
      }

      // Check if app was opened from a notification
      const lastResponse = await notificationService.getLastNotificationResponse();
      if (lastResponse) {
        handleNotificationTap(lastResponse.notification.request.content.data as NotificationData);
      }
    };

    if (settingsLoaded) {
      initNotifications();
    }
  }, [settingsLoaded, notificationsEnabled]);

  // Listen for notification taps while app is running
  useEffect(() => {
    const subscription = notificationService.addNotificationResponseListener((response) => {
      const data = response.notification.request.content.data as NotificationData;
      handleNotificationTap(data);
    });

    return () => subscription.remove();
  }, []);

  // Clear badge when app becomes active
  useEffect(() => {
    notificationService.clearBadge();
  }, []);

  const handleNotificationTap = (data: NotificationData) => {
    if (!navigationRef.current) return;

    switch (data.type) {
      case "run_completed":
      case "run_failed":
        // Navigate to History tab to see run details
        navigationRef.current.navigate("Tabs", { screen: "History" });
        break;

      case "workcell_started":
      case "workcell_completed":
        // Navigate to Kernel tab to see workcell
        navigationRef.current.navigate("Tabs", { screen: "Kernel" });
        break;

      case "kernel_error":
        // Navigate to Kernel tab
        navigationRef.current.navigate("Tabs", { screen: "Kernel" });
        break;

      default:
        // Default to Today screen
        navigationRef.current.navigate("Tabs", { screen: "Today" });
    }

    // If there's a beadId, navigate to the bead detail
    if (data.beadId) {
      setTimeout(() => {
        navigationRef.current?.navigate("BeadDetail", { beadId: data.beadId as string });
      }, 100);
    }
  };

  const hydrated = authHydrated && runsHydrated && settingsLoaded;

  if (!hydrated) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#5de4c7" />
        <Text style={styles.loadingText}>Preparing Cyntra Mobile...</Text>
      </View>
    );
  }

  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <OfflineBanner />
        <RootNavigator navigationRef={navigationRef} />
        <StatusBar style="light" />
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0f1116"
  },
  loadingText: {
    marginTop: 12,
    color: "#f4f6fb"
  }
});
