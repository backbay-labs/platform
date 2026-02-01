import { useCallback, useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track, type RemoteAudioTrack, type RemoteVideoTrack } from "livekit-client";

export type LiveKitStatus = "disconnected" | "connecting" | "connected" | "reconnecting";

export function useLiveKitRoom() {
  const roomRef = useRef<Room | null>(null);
  const [status, setStatus] = useState<LiveKitStatus>("disconnected");
  const [videoTrack, setVideoTrack] = useState<RemoteVideoTrack | null>(null);
  const [audioTrack, setAudioTrack] = useState<RemoteAudioTrack | null>(null);

  const connect = useCallback(async (options: { url: string; token: string }) => {
    if (roomRef.current) {
      roomRef.current.disconnect();
      roomRef.current = null;
    }

    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
    });

    room.on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind === Track.Kind.Video) {
        setVideoTrack(track as RemoteVideoTrack);
      } else if (track.kind === Track.Kind.Audio) {
        setAudioTrack(track as RemoteAudioTrack);
      }
    });

    room.on(RoomEvent.TrackUnsubscribed, (track) => {
      if (track.kind === Track.Kind.Video) {
        setVideoTrack(null);
      } else if (track.kind === Track.Kind.Audio) {
        setAudioTrack(null);
      }
    });

    room.on(RoomEvent.Reconnecting, () => setStatus("reconnecting"));
    room.on(RoomEvent.Reconnected, () => setStatus("connected"));
    room.on(RoomEvent.Disconnected, () => {
      setStatus("disconnected");
      setVideoTrack(null);
      setAudioTrack(null);
    });

    setStatus("connecting");
    await room.connect(options.url, options.token);
    roomRef.current = room;
    setStatus("connected");
  }, []);

  const disconnect = useCallback(() => {
    if (roomRef.current) {
      roomRef.current.disconnect();
      roomRef.current = null;
    }
    setStatus("disconnected");
    setVideoTrack(null);
    setAudioTrack(null);
  }, []);

  useEffect(() => {
    return () => {
      if (roomRef.current) {
        roomRef.current.disconnect();
      }
    };
  }, []);

  return {
    status,
    videoTrack,
    audioTrack,
    connect,
    disconnect,
  };
}
