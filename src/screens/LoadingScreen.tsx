import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, DimensionValue, Easing, Text, View, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Logo } from "@/components/Logo";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/Button";
import { theme } from "@/theme/tokens";

export function LoadingScreen({ state = "loading", onRetry }: { state?: "loading" | "error"; onRetry?: () => void }) {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion); }, []);

  if (state === "error") {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.inner}>
          <View style={styles.body}>
            <View style={styles.errIcon}>
              <Icon name="cloud-off" size={44} color={theme.color.tryAgain} strokeWidth={2.2} />
            </View>
            <Text style={styles.errTitle}>We couldn't get the words</Text>
            <Text style={styles.errSub}>Check the internet and try again.</Text>
          </View>
          <Button variant="primary" size="lg" fullWidth onPress={onRetry}
            icon={<Icon name="rotate-ccw" size={22} color="#fff" />}>
            Try again
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.inner}>
        <View style={styles.body}>
          <Ring reduceMotion={reduceMotion} />
          <Text style={styles.loadTitle}>Getting this week's words</Text>
          <Dots reduceMotion={reduceMotion} />
        </View>
        <SkeletonCard reduceMotion={reduceMotion} />
      </View>
    </SafeAreaView>
  );
}

function Ring({ reduceMotion }: { reduceMotion: boolean }) {
  const spin = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const spinLoop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    const floatLoop = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(float, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    spinLoop.start();
    floatLoop.start();
    return () => { spinLoop.stop(); floatLoop.stop(); };
  }, [reduceMotion, spin, float]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const translateY = float.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });
  return (
    <View style={styles.ringWrap}>
      <Animated.View style={[styles.ring, { transform: [{ rotate }] }]} />
      <Animated.View style={{ transform: [{ translateY }] }}>
        <Logo size={76} />
      </Animated.View>
    </View>
  );
}

function Dots({ reduceMotion }: { reduceMotion: boolean }) {
  const vals = [useRef(new Animated.Value(0.4)).current, useRef(new Animated.Value(0.4)).current, useRef(new Animated.Value(0.4)).current];
  useEffect(() => {
    if (reduceMotion) return;
    const loops = vals.map((v, i) =>
      Animated.loop(Animated.sequence([
        Animated.delay(i * 160),
        Animated.timing(v, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.4, duration: 500, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [reduceMotion, vals]);
  return (
    <View style={styles.dots}>
      {vals.map((v, i) => (
        <Animated.View key={i} style={[styles.dot, { opacity: v, transform: [{ scale: v }] }]} />
      ))}
    </View>
  );
}

function SkeletonCard({ reduceMotion }: { reduceMotion: boolean }) {
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const pulseLoop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.5, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [reduceMotion, pulse]);
  const Bar = ({ w, h, r = 8 }: { w: DimensionValue; h: number; r?: number }) => (
    <Animated.View style={{ width: w, height: h, borderRadius: r, backgroundColor: theme.color.sunken, opacity: pulse }} />
  );
  return (
    <View style={styles.skel}>
      <View style={styles.skelRow}><Bar w={90} h={22} /><Bar w={70} h={22} /></View>
      <View style={{ height: 14 }} />
      <Bar w={"70%"} h={30} />
      <View style={{ height: 12 }} />
      <Bar w={"100%"} h={12} r={999} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.bg },
  inner: { flex: 1, width: "100%", maxWidth: theme.contentMax, alignSelf: "center", paddingHorizontal: 28, paddingBottom: 30 },
  body: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6 },
  ringWrap: { width: 132, height: 132, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", width: 132, height: 132, borderRadius: 999, borderWidth: 5, borderColor: theme.color.brandTint, borderTopColor: theme.color.brand },
  loadTitle: { fontFamily: theme.font.display.bold, fontSize: 24, color: theme.color.textStrong, marginTop: 26 },
  dots: { flexDirection: "row", gap: 8, marginTop: 14 },
  dot: { width: 12, height: 12, borderRadius: 999, backgroundColor: theme.color.brand },
  errIcon: { width: 96, height: 96, borderRadius: 999, backgroundColor: theme.color.tryAgainTint, borderWidth: 2, borderColor: "#FFD6D6", alignItems: "center", justifyContent: "center", marginBottom: 12 },
  errTitle: { fontFamily: theme.font.display.bold, fontSize: 26, color: theme.color.textStrong },
  errSub: { fontFamily: theme.font.body.bold, fontSize: 15, color: theme.color.textMuted, textAlign: "center", maxWidth: 250 },
  skel: { borderRadius: theme.radius.lg, padding: 20, backgroundColor: theme.color.card, borderWidth: 2, borderColor: theme.color.border, ...theme.shadow("sm") },
  skelRow: { flexDirection: "row", justifyContent: "space-between" },
});
