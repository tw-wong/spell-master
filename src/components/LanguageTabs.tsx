import { Pressable, Text, View, StyleSheet } from "react-native";
import { theme } from "@/theme/tokens";
import type { LangMeta } from "@/data/words";

export function LanguageTabs({ langs, value, onChange, counts, compact = false }: {
  langs: LangMeta[];
  value: string;
  onChange: (id: string) => void;
  counts?: Record<string, number>;
  compact?: boolean;
}) {
  const h = compact ? 52 : 62;
  return (
    <View accessibilityRole="tablist" style={styles.row}>
      {langs.map((l) => {
        const active = l.id === value;
        return (
          <View key={l.id} style={[styles.shell, { height: h + (active ? 5 : 0) }]}>
            {active && <View style={[styles.ledge, { height: h }]} />}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={l.label}
              onPress={() => onChange(l.id)}
              style={({ pressed }) => [
                styles.face,
                { height: h, top: active && pressed ? 3 : 0 },
                active
                  ? { backgroundColor: theme.color.brand, borderColor: theme.color.brand }
                  : { backgroundColor: theme.color.card, borderColor: theme.color.border },
              ]}
            >
              <Text numberOfLines={1} style={[styles.label, { fontSize: compact ? 16 : 18, color: active ? "#fff" : theme.color.textStrong }]}>
                {l.native}
              </Text>
              {counts && !compact && (
                <Text style={[styles.count, { color: active ? "rgba(255,255,255,0.82)" : theme.color.textMuted }]}>
                  {counts[l.id] ?? 0} words
                </Text>
              )}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  shell: { flex: 1, minWidth: 0, justifyContent: "flex-start" },
  ledge: {
    position: "absolute", left: 0, right: 0, top: 5,
    borderRadius: theme.radius.pill, backgroundColor: theme.color.brandLedge,
  },
  face: {
    borderRadius: theme.radius.pill, borderWidth: 2,
    alignItems: "center", justifyContent: "center", gap: 1, paddingHorizontal: 6,
  },
  label: { fontFamily: theme.font.display.bold, lineHeight: 20 },
  count: { fontFamily: theme.font.body.black, fontSize: 11.5 },
});
