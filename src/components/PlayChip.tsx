import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet } from "react-native";
import { Icon } from "@/components/Icon";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { theme, palette } from "@/theme/tokens";
import type { AudioStatus } from "@/lib/audioController";

export function PlayChip({ status, onPress, label, size = 40 }: {
  status: AudioStatus; onPress: () => void; label: string; size?: number;
}) {
  const reduceMotion = useReduceMotion();
  const loading = status === "loading";
  const error = status === "error";
  const playing = status === "playing";
  const iconName = error ? "rotate-ccw" : playing ? "volume-2" : "play";
  const iconColor = error ? theme.color.tryAgain : theme.color.brand;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={loading ? "Getting the sound" : label}
      accessibilityState={{ busy: loading, disabled: loading }}
      disabled={loading}
      onPress={loading ? undefined : onPress}
      style={[
        styles.chip,
        { width: size, height: size, borderRadius: theme.radius.pill },
        error
          ? { backgroundColor: theme.color.tryAgainTint, borderWidth: 2, borderColor: theme.color.tryAgain }
          : { backgroundColor: palette.purple100 },
      ]}
    >
      {loading ? (
        <ChipSpinner size={size} reduceMotion={reduceMotion} />
      ) : (
        <Icon name={iconName} size={Math.round(size * 0.5)} color={iconColor} />
      )}
    </Pressable>
  );
}

function ChipSpinner({ size, reduceMotion }: { size: number; reduceMotion: boolean }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const d = Math.round(size * 0.5);
  return (
    <Animated.View
      style={{
        width: d, height: d, borderRadius: theme.radius.pill, borderWidth: 3,
        borderColor: palette.purple200, borderTopColor: theme.color.brand,
        transform: [{ rotate }],
      }}
    />
  );
}

const styles = StyleSheet.create({
  chip: { alignItems: "center", justifyContent: "center" },
});
