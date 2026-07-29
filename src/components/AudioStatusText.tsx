import { Text, StyleSheet } from "react-native";
import { theme } from "@/theme/tokens";
import type { AudioStatus } from "@/lib/audioController";

export function audioStatusCopy(status: AudioStatus, idleText: string): { text: string; color: string } {
  switch (status) {
    case "loading":
      return { text: "Getting the sound…", color: theme.color.brand };
    case "playing":
      return { text: "Listen carefully…", color: theme.color.brand };
    case "error":
      return { text: "Couldn't get the sound.\nTap to try again.", color: theme.color.tryAgain };
    default:
      return { text: idleText, color: theme.color.textMuted };
  }
}

export function AudioStatusText({ status, idleText = "Tap to hear it" }: { status: AudioStatus; idleText?: string }) {
  const { text, color } = audioStatusCopy(status, idleText);
  return (
    <Text accessibilityLiveRegion="polite" style={[styles.text, { color }]}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: theme.font.body.bold, fontSize: 15, textAlign: "center", minHeight: 44, marginTop: 6 },
});
