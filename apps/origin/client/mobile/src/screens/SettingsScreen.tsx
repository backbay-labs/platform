import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { palette } from "../lib/theme";
import { useSettingsStore, Settings, NotificationSettings } from "../state/settingsStore";
import { kernelApi } from "../lib/kernelApi";
import { useAuthStore } from "../state/authStore";
import { notificationService } from "../lib/notifications";

const PRESET_ENDPOINTS = [
  { label: "Local Dev", url: "http://localhost:8420" },
  { label: "Local Network", url: "http://192.168.1.100:8420" },
  { label: "Production", url: "https://api.cyntra.dev" },
];

const REFRESH_INTERVALS = [
  { label: "Off", value: 0 },
  { label: "5s", value: 5 },
  { label: "10s", value: 10 },
  { label: "30s", value: 30 },
  { label: "60s", value: 60 },
];

interface SettingsRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  description?: string;
  children: React.ReactNode;
}

function SettingsRow({ icon, label, description, children }: SettingsRowProps) {
  return (
    <View style={styles.settingsRow}>
      <View style={styles.settingsRowLeft}>
        <View style={styles.settingsIcon}>
          <Ionicons name={icon} size={20} color={palette.accent} />
        </View>
        <View style={styles.settingsLabels}>
          <Text style={styles.settingsLabel}>{label}</Text>
          {description && <Text style={styles.settingsDescription}>{description}</Text>}
        </View>
      </View>
      <View style={styles.settingsRowRight}>{children}</View>
    </View>
  );
}

interface ConnectionTestResult {
  status: "idle" | "testing" | "success" | "error";
  latencyMs?: number;
  error?: string;
}

export default function SettingsScreen() {
  const { settings, updateSettings, resetSettings, testConnection, loadSettings, isLoaded } =
    useSettingsStore();

  const logout = useAuthStore((s) => s.logout);

  const [endpointInput, setEndpointInput] = useState(settings.apiEndpoint);
  const [endpointDirty, setEndpointDirty] = useState(false);
  const [connectionTest, setConnectionTest] = useState<ConnectionTestResult>({ status: "idle" });

  useEffect(() => {
    if (!isLoaded) {
      loadSettings();
    }
  }, [isLoaded, loadSettings]);

  useEffect(() => {
    setEndpointInput(settings.apiEndpoint);
  }, [settings.apiEndpoint]);

  const handleEndpointChange = (text: string) => {
    setEndpointInput(text);
    setEndpointDirty(text !== settings.apiEndpoint);
    setConnectionTest({ status: "idle" });
  };

  const handleTestConnection = useCallback(async () => {
    Keyboard.dismiss();
    setConnectionTest({ status: "testing" });

    const result = await testConnection(endpointInput);

    if (result.success) {
      setConnectionTest({
        status: "success",
        latencyMs: result.latencyMs,
      });
    } else {
      setConnectionTest({
        status: "error",
        error: result.error,
      });
    }
  }, [endpointInput, testConnection]);

  const handleSaveEndpoint = useCallback(async () => {
    Keyboard.dismiss();

    // Test first if not already tested successfully
    if (connectionTest.status !== "success") {
      setConnectionTest({ status: "testing" });
      const result = await testConnection(endpointInput);

      if (!result.success) {
        setConnectionTest({ status: "error", error: result.error });
        Alert.alert(
          "Connection Failed",
          `Could not connect to ${endpointInput}\n\n${result.error}`,
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Save Anyway",
              style: "destructive",
              onPress: () => saveEndpoint(),
            },
          ]
        );
        return;
      }
    }

    saveEndpoint();
  }, [endpointInput, connectionTest, testConnection]);

  const saveEndpoint = async () => {
    await updateSettings({ apiEndpoint: endpointInput });
    kernelApi.setBaseUrl(endpointInput);
    setEndpointDirty(false);
    setConnectionTest({ status: "success", latencyMs: connectionTest.latencyMs });
  };

  const handlePresetSelect = (url: string) => {
    setEndpointInput(url);
    setEndpointDirty(url !== settings.apiEndpoint);
    setConnectionTest({ status: "idle" });
  };

  const handleToggle = (key: keyof Settings, value: boolean) => {
    updateSettings({ [key]: value });
  };

  const handleNotificationToggle = async (key: keyof NotificationSettings, value: boolean) => {
    const newNotifications = { ...settings.notifications, [key]: value };
    await updateSettings({ notifications: newNotifications });

    // If enabling master toggle, request permissions
    if (key === "enabled" && value) {
      const granted = await notificationService.requestPermissions();
      if (!granted) {
        // User denied - revert toggle
        await updateSettings({
          notifications: { ...newNotifications, enabled: false },
        });
        Alert.alert(
          "Notifications Disabled",
          "Push notifications are disabled in your device settings. Please enable them to receive run updates.",
          [{ text: "OK" }]
        );
      }
    }
  };

  const handleIntervalChange = (value: number) => {
    updateSettings({ autoRefreshInterval: value });
  };

  const handleReset = () => {
    Alert.alert(
      "Reset Settings",
      "This will reset all settings to their default values. Continue?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: async () => {
            await resetSettings();
            kernelApi.setBaseUrl(settings.apiEndpoint);
          },
        },
      ]
    );
  };

  const handleLogout = () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: () => logout(),
      },
    ]);
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Settings</Text>
          <Text style={styles.subtitle}>Configure your Cyntra mobile client</Text>
        </View>

        {/* API Endpoint Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>API Connection</Text>

          <View style={styles.card}>
            <Text style={styles.inputLabel}>Kernel API Endpoint</Text>
            <View style={styles.endpointInputRow}>
              <TextInput
                style={styles.endpointInput}
                value={endpointInput}
                onChangeText={handleEndpointChange}
                placeholder="http://localhost:8420"
                placeholderTextColor={palette.muted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
              {endpointDirty && (
                <View style={styles.dirtyIndicator} />
              )}
            </View>

            {/* Preset buttons */}
            <View style={styles.presetRow}>
              {PRESET_ENDPOINTS.map((preset) => (
                <Pressable
                  key={preset.url}
                  style={[
                    styles.presetButton,
                    endpointInput === preset.url && styles.presetButtonActive,
                  ]}
                  onPress={() => handlePresetSelect(preset.url)}
                >
                  <Text
                    style={[
                      styles.presetButtonText,
                      endpointInput === preset.url && styles.presetButtonTextActive,
                    ]}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Connection test status */}
            {connectionTest.status !== "idle" && (
              <View style={styles.connectionStatus}>
                {connectionTest.status === "testing" && (
                  <>
                    <ActivityIndicator size="small" color={palette.accent} />
                    <Text style={styles.connectionStatusText}>Testing connection...</Text>
                  </>
                )}
                {connectionTest.status === "success" && (
                  <>
                    <Ionicons name="checkmark-circle" size={18} color="#10b981" />
                    <Text style={[styles.connectionStatusText, { color: "#10b981" }]}>
                      Connected{connectionTest.latencyMs ? ` (${connectionTest.latencyMs}ms)` : ""}
                    </Text>
                  </>
                )}
                {connectionTest.status === "error" && (
                  <>
                    <Ionicons name="close-circle" size={18} color="#ef4444" />
                    <Text style={[styles.connectionStatusText, { color: "#ef4444" }]}>
                      {connectionTest.error || "Connection failed"}
                    </Text>
                  </>
                )}
              </View>
            )}

            {/* Action buttons */}
            <View style={styles.endpointActions}>
              <Pressable
                style={styles.testButton}
                onPress={handleTestConnection}
                disabled={connectionTest.status === "testing"}
              >
                <Ionicons name="pulse-outline" size={18} color={palette.accent} />
                <Text style={styles.testButtonText}>Test</Text>
              </Pressable>

              <Pressable
                style={[
                  styles.saveButton,
                  !endpointDirty && styles.saveButtonDisabled,
                ]}
                onPress={handleSaveEndpoint}
                disabled={!endpointDirty || connectionTest.status === "testing"}
              >
                <Ionicons name="save-outline" size={18} color={palette.background} />
                <Text style={styles.saveButtonText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Connection Options */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Connection Options</Text>

          <View style={styles.card}>
            <SettingsRow
              icon="wifi-outline"
              label="WebSocket Updates"
              description="Real-time kernel status updates"
            >
              <Switch
                value={settings.wsEnabled}
                onValueChange={(v) => handleToggle("wsEnabled", v)}
                trackColor={{ false: palette.border, true: palette.accent }}
                thumbColor="#fff"
              />
            </SettingsRow>

            <View style={styles.divider} />

            <View style={styles.intervalRow}>
              <View style={styles.intervalLabel}>
                <Ionicons name="refresh-outline" size={20} color={palette.accent} />
                <Text style={styles.settingsLabel}>Auto Refresh</Text>
              </View>
              <View style={styles.intervalButtons}>
                {REFRESH_INTERVALS.map((interval) => (
                  <Pressable
                    key={interval.value}
                    style={[
                      styles.intervalButton,
                      settings.autoRefreshInterval === interval.value &&
                        styles.intervalButtonActive,
                    ]}
                    onPress={() => handleIntervalChange(interval.value)}
                  >
                    <Text
                      style={[
                        styles.intervalButtonText,
                        settings.autoRefreshInterval === interval.value &&
                          styles.intervalButtonTextActive,
                      ]}
                    >
                      {interval.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        </View>

        {/* Preferences */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Preferences</Text>

          <View style={styles.card}>
            <SettingsRow
              icon="phone-portrait-outline"
              label="Haptic Feedback"
              description="Vibration on button presses"
            >
              <Switch
                value={settings.hapticFeedback}
                onValueChange={(v) => handleToggle("hapticFeedback", v)}
                trackColor={{ false: palette.border, true: palette.accent }}
                thumbColor="#fff"
              />
            </SettingsRow>
          </View>
        </View>

        {/* Notifications */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Notifications</Text>

          <View style={styles.card}>
            <SettingsRow
              icon="notifications-outline"
              label="Push Notifications"
              description="Receive updates when runs complete"
            >
              <Switch
                value={settings.notifications.enabled}
                onValueChange={(v) => handleNotificationToggle("enabled", v)}
                trackColor={{ false: palette.border, true: palette.accent }}
                thumbColor="#fff"
              />
            </SettingsRow>

            {settings.notifications.enabled && (
              <>
                <View style={styles.divider} />

                <View style={styles.notificationSubsection}>
                  <Text style={styles.notificationSubsectionLabel}>Notify me when...</Text>

                  <View style={styles.notificationOption}>
                    <View style={styles.notificationOptionLeft}>
                      <Ionicons name="checkmark-circle-outline" size={18} color="#10b981" />
                      <Text style={styles.notificationOptionText}>Run completed successfully</Text>
                    </View>
                    <Switch
                      value={settings.notifications.runCompleted}
                      onValueChange={(v) => handleNotificationToggle("runCompleted", v)}
                      trackColor={{ false: palette.border, true: palette.accent }}
                      thumbColor="#fff"
                    />
                  </View>

                  <View style={styles.notificationOption}>
                    <View style={styles.notificationOptionLeft}>
                      <Ionicons name="close-circle-outline" size={18} color="#ef4444" />
                      <Text style={styles.notificationOptionText}>Run failed</Text>
                    </View>
                    <Switch
                      value={settings.notifications.runFailed}
                      onValueChange={(v) => handleNotificationToggle("runFailed", v)}
                      trackColor={{ false: palette.border, true: palette.accent }}
                      thumbColor="#fff"
                    />
                  </View>

                  <View style={styles.notificationOption}>
                    <View style={styles.notificationOptionLeft}>
                      <Ionicons name="play-circle-outline" size={18} color={palette.accent} />
                      <Text style={styles.notificationOptionText}>Workcell started</Text>
                    </View>
                    <Switch
                      value={settings.notifications.workcellStarted}
                      onValueChange={(v) => handleNotificationToggle("workcellStarted", v)}
                      trackColor={{ false: palette.border, true: palette.accent }}
                      thumbColor="#fff"
                    />
                  </View>
                </View>

                <View style={styles.divider} />

                <SettingsRow
                  icon="volume-high-outline"
                  label="Sound"
                  description="Play sound with notifications"
                >
                  <Switch
                    value={settings.notifications.soundEnabled}
                    onValueChange={(v) => handleNotificationToggle("soundEnabled", v)}
                    trackColor={{ false: palette.border, true: palette.accent }}
                    thumbColor="#fff"
                  />
                </SettingsRow>

                <View style={styles.divider} />

                <View style={styles.testNotificationRow}>
                  <Text style={styles.testNotificationLabel}>Test notifications</Text>
                  <View style={styles.testNotificationButtons}>
                    <Pressable
                      style={styles.testNotificationButton}
                      onPress={() => {
                        notificationService.notifyRunCompleted({
                          id: "test-run-001",
                          beadId: "test-bead",
                          beadTitle: "Test: Fix auth flow",
                          toolchain: "claude",
                          status: "success",
                          startedAt: new Date(Date.now() - 60000).toISOString(),
                          endedAt: new Date().toISOString(),
                          gates: [
                            { name: "pytest", status: "passed" },
                            { name: "mypy", status: "passed" },
                          ],
                        });
                      }}
                    >
                      <Ionicons name="checkmark-circle" size={16} color="#10b981" />
                      <Text style={styles.testNotificationButtonText}>Success</Text>
                    </Pressable>

                    <Pressable
                      style={styles.testNotificationButton}
                      onPress={() => {
                        notificationService.notifyRunCompleted({
                          id: "test-run-002",
                          beadId: "test-bead",
                          beadTitle: "Test: Refactor config",
                          toolchain: "codex",
                          status: "failed",
                          startedAt: new Date(Date.now() - 45000).toISOString(),
                          endedAt: new Date().toISOString(),
                          gates: [
                            { name: "pytest", status: "failed", message: "2 tests failed" },
                          ],
                        });
                      }}
                    >
                      <Ionicons name="close-circle" size={16} color="#ef4444" />
                      <Text style={styles.testNotificationButtonText}>Failed</Text>
                    </Pressable>

                    <Pressable
                      style={styles.testNotificationButton}
                      onPress={() => {
                        notificationService.notifyWorkcellStarted({
                          id: "test-wc-001",
                          beadId: "test-bead",
                          beadTitle: "Test: Add dark mode",
                          toolchain: "claude",
                          status: "running",
                          branch: "feat/dark-mode",
                          startedAt: new Date().toISOString(),
                          elapsedSeconds: 0,
                          currentStep: "Initializing...",
                        });
                      }}
                    >
                      <Ionicons name="play-circle" size={16} color={palette.accent} />
                      <Text style={styles.testNotificationButtonText}>Started</Text>
                    </Pressable>
                  </View>
                </View>
              </>
            )}
          </View>
        </View>

        {/* Debug Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Debug</Text>

          <View style={styles.card}>
            <View style={styles.debugRow}>
              <Text style={styles.debugLabel}>Current Endpoint</Text>
              <Text style={styles.debugValue} numberOfLines={1}>
                {kernelApi.getBaseUrl()}
              </Text>
            </View>
            <View style={styles.debugRow}>
              <Text style={styles.debugLabel}>App Version</Text>
              <Text style={styles.debugValue}>1.0.0</Text>
            </View>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.section}>
          <Pressable style={styles.resetButton} onPress={handleReset}>
            <Ionicons name="refresh-circle-outline" size={20} color={palette.muted} />
            <Text style={styles.resetButtonText}>Reset to Defaults</Text>
          </Pressable>

          <Pressable style={styles.logoutButton} onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={20} color="#ef4444" />
            <Text style={styles.logoutButtonText}>Sign Out</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 24,
  },
  title: {
    color: palette.text,
    fontSize: 28,
    fontWeight: "700",
  },
  subtitle: {
    color: palette.muted,
    fontSize: 14,
    marginTop: 4,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 10,
    marginLeft: 4,
  },
  card: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 16,
  },
  inputLabel: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: "500",
    marginBottom: 8,
  },
  endpointInputRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  endpointInput: {
    flex: 1,
    backgroundColor: palette.background,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: palette.text,
    fontSize: 14,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  dirtyIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#f59e0b",
    marginLeft: 8,
  },
  presetRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  presetButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.background,
  },
  presetButtonActive: {
    borderColor: palette.accent,
    backgroundColor: `${palette.accent}20`,
  },
  presetButtonText: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: "500",
  },
  presetButtonTextActive: {
    color: palette.accent,
  },
  connectionStatus: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    gap: 8,
  },
  connectionStatusText: {
    color: palette.muted,
    fontSize: 13,
  },
  endpointActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
  },
  testButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: palette.accent,
    gap: 6,
  },
  testButtonText: {
    color: palette.accent,
    fontSize: 14,
    fontWeight: "600",
  },
  saveButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: palette.accent,
    gap: 6,
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: palette.background,
    fontSize: 14,
    fontWeight: "600",
  },
  settingsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  settingsRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 12,
  },
  settingsRowRight: {},
  settingsIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: `${palette.accent}20`,
    alignItems: "center",
    justifyContent: "center",
  },
  settingsLabels: {
    flex: 1,
  },
  settingsLabel: {
    color: palette.text,
    fontSize: 15,
    fontWeight: "500",
  },
  settingsDescription: {
    color: palette.muted,
    fontSize: 12,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: palette.border,
    marginVertical: 14,
  },
  intervalRow: {
    gap: 12,
  },
  intervalLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  intervalButtons: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    marginLeft: 48,
  },
  intervalButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.background,
  },
  intervalButtonActive: {
    borderColor: palette.accent,
    backgroundColor: `${palette.accent}20`,
  },
  intervalButtonText: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: "500",
  },
  intervalButtonTextActive: {
    color: palette.accent,
  },
  debugRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  debugLabel: {
    color: palette.muted,
    fontSize: 13,
  },
  debugValue: {
    color: palette.text,
    fontSize: 13,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    maxWidth: "60%",
  },
  resetButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    gap: 8,
    marginBottom: 12,
  },
  resetButtonText: {
    color: palette.muted,
    fontSize: 15,
    fontWeight: "500",
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.3)",
    backgroundColor: "rgba(239, 68, 68, 0.1)",
    gap: 8,
  },
  logoutButtonText: {
    color: "#ef4444",
    fontSize: 15,
    fontWeight: "500",
  },
  notificationSubsection: {
    paddingLeft: 4,
  },
  notificationSubsectionLabel: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: "500",
    marginBottom: 12,
  },
  notificationOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  notificationOptionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  notificationOptionText: {
    color: palette.text,
    fontSize: 14,
  },
  testNotificationRow: {
    paddingTop: 4,
  },
  testNotificationLabel: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: "500",
    marginBottom: 10,
  },
  testNotificationButtons: {
    flexDirection: "row",
    gap: 8,
  },
  testNotificationButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.background,
  },
  testNotificationButtonText: {
    color: palette.text,
    fontSize: 12,
    fontWeight: "500",
  },
});
