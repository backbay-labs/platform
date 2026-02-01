/**
 * Push Notification Service for Cyntra Mobile
 *
 * Handles local notifications for kernel run completions,
 * workcell status changes, and other kernel events.
 */

import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { Platform } from "react-native";
import type { KernelRun, Workcell } from "./kernelTypes";

// Notification channel for Android
const CHANNEL_ID = "cyntra-kernel";

export type NotificationType =
  | "run_completed"
  | "run_failed"
  | "workcell_started"
  | "workcell_completed"
  | "kernel_error";

export interface NotificationData {
  type: NotificationType;
  runId?: string;
  beadId?: string;
  workcellId?: string;
  [key: string]: unknown;
}

class NotificationService {
  private initialized = false;
  private expoPushToken: string | null = null;

  /**
   * Initialize the notification service
   * Must be called before scheduling notifications
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    // Set up notification handler (how to display when app is foregrounded)
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });

    // Create Android notification channel
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: "Cyntra Kernel",
        description: "Notifications for kernel runs and workcell status",
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#5de4c7",
        sound: "default",
      });
    }

    this.initialized = true;
  }

  /**
   * Request notification permissions
   * Returns true if granted
   */
  async requestPermissions(): Promise<boolean> {
    if (!Device.isDevice) {
      console.log("Push notifications only work on physical devices");
      return false;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();

    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") {
      console.log("Notification permissions not granted");
      return false;
    }

    return true;
  }

  /**
   * Get the Expo push token for remote notifications
   */
  async getExpoPushToken(): Promise<string | null> {
    if (this.expoPushToken) return this.expoPushToken;

    if (!Device.isDevice) {
      return null;
    }

    try {
      const token = await Notifications.getExpoPushTokenAsync({
        projectId: process.env.EXPO_PUBLIC_PROJECT_ID,
      });
      this.expoPushToken = token.data;
      return this.expoPushToken;
    } catch (error) {
      console.error("Failed to get Expo push token:", error);
      return null;
    }
  }

  /**
   * Schedule a local notification for run completion
   */
  async notifyRunCompleted(run: KernelRun): Promise<void> {
    const isSuccess = run.status === "success";
    const passedGates = run.gates.filter((g) => g.status === "passed").length;
    const totalGates = run.gates.length;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: isSuccess ? "Run Completed" : "Run Failed",
        body: isSuccess
          ? `${run.beadTitle}\n${passedGates}/${totalGates} gates passed`
          : `${run.beadTitle}\nCheck gate results for details`,
        data: {
          type: isSuccess ? "run_completed" : "run_failed",
          runId: run.id,
          beadId: run.beadId,
        } as NotificationData,
        sound: "default",
        ...(Platform.OS === "android" && {
          channelId: CHANNEL_ID,
          color: isSuccess ? "#10b981" : "#ef4444",
        }),
        ...(Platform.OS === "ios" && {
          categoryIdentifier: "run_result",
        }),
      },
      trigger: null, // Immediate
    });
  }

  /**
   * Schedule a local notification for workcell started
   */
  async notifyWorkcellStarted(workcell: Workcell): Promise<void> {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Workcell Started",
        body: `${workcell.beadTitle}\nToolchain: ${workcell.toolchain.toUpperCase()}`,
        data: {
          type: "workcell_started",
          workcellId: workcell.id,
          beadId: workcell.beadId,
        } as NotificationData,
        sound: "default",
        ...(Platform.OS === "android" && {
          channelId: CHANNEL_ID,
          color: "#5de4c7",
        }),
      },
      trigger: null,
    });
  }

  /**
   * Schedule a local notification for workcell completed
   */
  async notifyWorkcellCompleted(
    workcellId: string,
    beadTitle: string,
    status: "success" | "failed"
  ): Promise<void> {
    const isSuccess = status === "success";

    await Notifications.scheduleNotificationAsync({
      content: {
        title: isSuccess ? "Workcell Succeeded" : "Workcell Failed",
        body: beadTitle,
        data: {
          type: "workcell_completed",
          workcellId,
        } as NotificationData,
        sound: "default",
        ...(Platform.OS === "android" && {
          channelId: CHANNEL_ID,
          color: isSuccess ? "#10b981" : "#ef4444",
        }),
      },
      trigger: null,
    });
  }

  /**
   * Schedule a notification for kernel errors
   */
  async notifyKernelError(message: string): Promise<void> {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Kernel Error",
        body: message,
        data: {
          type: "kernel_error",
        } as NotificationData,
        sound: "default",
        ...(Platform.OS === "android" && {
          channelId: CHANNEL_ID,
          color: "#ef4444",
        }),
      },
      trigger: null,
    });
  }

  /**
   * Cancel all pending notifications
   */
  async cancelAll(): Promise<void> {
    await Notifications.cancelAllScheduledNotificationsAsync();
  }

  /**
   * Get the number of unread notifications (badge count)
   */
  async getBadgeCount(): Promise<number> {
    return await Notifications.getBadgeCountAsync();
  }

  /**
   * Set the badge count
   */
  async setBadgeCount(count: number): Promise<void> {
    await Notifications.setBadgeCountAsync(count);
  }

  /**
   * Clear the badge count
   */
  async clearBadge(): Promise<void> {
    await Notifications.setBadgeCountAsync(0);
  }

  /**
   * Add a listener for when a notification is received while app is foregrounded
   */
  addNotificationReceivedListener(
    callback: (notification: Notifications.Notification) => void
  ): Notifications.Subscription {
    return Notifications.addNotificationReceivedListener(callback);
  }

  /**
   * Add a listener for when user taps on a notification
   */
  addNotificationResponseListener(
    callback: (response: Notifications.NotificationResponse) => void
  ): Notifications.Subscription {
    return Notifications.addNotificationResponseReceivedListener(callback);
  }

  /**
   * Get the last notification response (if app was opened from notification)
   */
  async getLastNotificationResponse(): Promise<Notifications.NotificationResponse | null> {
    return await Notifications.getLastNotificationResponseAsync();
  }
}

// Singleton instance
export const notificationService = new NotificationService();
