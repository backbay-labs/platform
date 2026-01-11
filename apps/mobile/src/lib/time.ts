import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { Run, RunEvent } from "./types";

export function formatClockFromSeconds(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const minutes = Math.floor(clamped / 60)
    .toString()
    .padStart(2, "0");
  const remainder = Math.floor(clamped % 60)
    .toString()
    .padStart(2, "0");
  return `${minutes}:${remainder}`;
}

export function formatDurationMinutes(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (minutes === 0) return `${hours} hr`;
  return `${hours} hr ${minutes} min`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

export function calculateElapsedMs(
  run: Run,
  events: RunEvent[],
  now: Date = new Date()
): number {
  const start = run.startedAt || run.createdAt;
  const startTime = new Date(start).getTime();
  let elapsed = now.getTime() - startTime;

  const relevantEvents = events
    .filter(
      (event) =>
        event.runId === run.id &&
        (event.type === "run_paused" || event.type === "run_resumed")
    )
    .sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

  let pausedAt: number | null = null;
  for (const event of relevantEvents) {
    const timestamp = new Date(event.timestamp).getTime();
    if (event.type === "run_paused") {
      pausedAt = timestamp;
    }

    if (event.type === "run_resumed" && pausedAt !== null) {
      elapsed -= timestamp - pausedAt;
      pausedAt = null;
    }
  }

  if (pausedAt !== null) {
    elapsed -= now.getTime() - pausedAt;
  }

  return Math.max(0, elapsed);
}

export function calculateRemainingSeconds(
  run: Run,
  events: RunEvent[],
  now: Date = new Date()
): number {
  const totalSeconds = run.durationMinutes * 60;
  const elapsedMs = calculateElapsedMs(run, events, now);
  return Math.max(0, totalSeconds - Math.floor(elapsedMs / 1000));
}

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === "web") return false;

  const current = await Notifications.getPermissionsAsync();
  if (current.granted || current.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) {
    return true;
  }

  const status = await Notifications.requestPermissionsAsync();
  return (
    status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  );
}

export async function scheduleRunEndNotification(run: Run): Promise<void> {
  if (!run.startedAt) return;
  const permitted = await requestNotificationPermissions();
  if (!permitted) return;

  const triggerDate =
    new Date(run.startedAt).getTime() + run.durationMinutes * 60 * 1000;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: `Run complete: ${run.title}`,
      body: "Tap to add a reflection.",
      data: { runId: run.id }
    },
    trigger:
      Platform.OS === "web"
        ? null
        : {
            date: triggerDate
          }
  });
}
