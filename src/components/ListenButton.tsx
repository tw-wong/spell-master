import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@/components/Icon";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { theme, palette } from "@/theme/tokens";
import type { AudioStatus } from "@/lib/audioController";

export function ListenButton({ status, onPress, label, size = 120 }: {
  status: AudioStatus; onPress: () => void; label: string; size?: number;
}) {
  const reduceMotion = useReduceMotion();
  const loading = status === "loading";
  const playing = status === "playing";
  const error = status === "error";
  const iconName = error ? "rotate-ccw" : "volume-2";
  const iconColor = error ? theme.color.tryAgain : loading ? theme.color.brand : "#fff";

  return (
    <View style={{ width: size, height: size, marginVertical: 8, alignItems: "center", justifyContent: "center" }}>
      {loading && <SpinArc reduceMotion={reduceMotion} />}
      {playing && <PulseRings size={size} reduceMotion={reduceMotion} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={loading ? "Getting the sound" : label}
        accessibilityState={{ busy: loading, disabled: loading }}
        disabled={loading}
        onPress={loading ? undefined : onPress}
        style={({ pressed }) => [
          styles.btn,
          { width: size, height: size, borderRadius: theme.radius.pill },
          error
            ? { backgroundColor: theme.color.card, borderWidth: 3, borderColor: theme.color.tryAgain }
            : loading
            ? { backgroundColor: palette.purple50, borderWidth: 3, borderColor: palette.purple100 }
            : { backgroundColor: theme.color.brand },
          pressed && !loading && { transform: [{ translateY: 3 }] },
        ]}
      >
        <Icon name={iconName} size={Math.round(size * 0.42)} color={iconColor} />
      </Pressable>
    </View>
  );
}

function SpinArc({ reduceMotion }: { reduceMotion: boolean }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute", top: -9, left: -9, right: -9, bottom: -9,
        borderRadius: theme.radius.pill, borderWidth: 5,
        borderColor: palette.purple100, borderTopColor: theme.color.brand,
        transform: [{ rotate }],
      }}
    />
  );
}

function PulseRings({ size, reduceMotion }: { size: number; reduceMotion: boolean }) {
  const rings = useRef([new Animated.Value(0), new Animated.Value(0)]).current;
  useEffect(() => {
    if (reduceMotion) return;
    const loops = rings.map((v, i) =>
      Animated.loop(Animated.sequence([
        Animated.delay(i * 450),
        Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ])),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [reduceMotion, rings]);
  return (
    <>
      {rings.map((v, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          style={{
            position: "absolute", top: 0, left: 0, width: size, height: size,
            borderRadius: theme.radius.pill, borderWidth: 3, borderColor: theme.color.brand,
            opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
            transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] }) }],
          }}
        />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: "center", justifyContent: "center" },
});
