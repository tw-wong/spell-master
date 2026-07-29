import { Pressable, Text, View, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "@/components/Screen";
import { Logo } from "@/components/Logo";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { Badge } from "@/components/Badge";
import { ProgressBar } from "@/components/ProgressBar";
import { Icon } from "@/components/Icon";
import { LanguageTabs } from "@/components/LanguageTabs";
import { useSession } from "@/state/SessionContext";
import { scoreWeek } from "@/lib/score";
import { hasDictation, dictationCount, wordCountFor } from "@/data/words";
import { theme } from "@/theme/tokens";

export function HomeScreen() {
  const router = useRouter();
  const { week, statuses, language, languages, setLanguage, weekNumber } = useSession();
  const counts = Object.fromEntries(languages.map((l) => [l.id, wordCountFor(l.id, weekNumber)]));
  const { correct, total } = scoreWeek(statuses);
  const hasWords = week.words.length > 0;
  const dict = hasDictation(week.week);

  return (
    <Screen style={{ paddingHorizontal: 24, paddingBottom: 28, paddingTop: 8 }}>
      <View style={styles.header}>
        <Logo size={44} />
        <Text style={styles.brand}>Spell Master</Text>
      </View>
      <Text style={styles.hello}>Hello! Ready to practise?</Text>

      <Text style={styles.chooseLabel}>CHOOSE A LANGUAGE</Text>
      <LanguageTabs langs={languages} value={language} onChange={setLanguage} counts={counts} />

      <Card tone="brand" elevation="lg" style={{ marginTop: 16 }}>
        <View style={styles.cardTop}>
          <Badge tone="solid">This week</Badge>
          <Pressable onPress={() => router.push("/weeks")} style={styles.weekChip}>
            <Text style={styles.weekChipText}>Week {week.week}</Text>
            <Icon name="chevron-down" size={16} color="#fff" />
          </Pressable>
        </View>
        <Text style={styles.theme}>{week.theme}</Text>
        {hasWords && (
          <View style={styles.progressRow}>
            <Text style={styles.learned}>{correct}/{total} learned</Text>
            <View style={{ flex: 1 }}>
              <ProgressBar value={correct} max={total} tone="gold" height={10} />
            </View>
          </View>
        )}
      </Card>

      {hasWords && dict && (
        <Pressable onPress={() => router.push("/dictation")}>
          <Card tone="paper" elevation="sm" style={styles.dictCard}>
            <View style={styles.dictIcon}><Icon name="ear" size={22} color={theme.color.brand} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.dictTitle}>Dictation</Text>
              <Text style={styles.dictSub}>{dictationCount(week.week)} sentence{dictationCount(week.week) === 1 ? "" : "s"}</Text>
            </View>
            <Icon name="chevron-right" size={22} color={theme.color.textMuted} />
          </Card>
        </Pressable>
      )}

      <View style={{ flex: 1 }} />

      <View style={{ gap: 14 }}>
        {hasWords && (
          <>
            <Button variant="primary" size="lg" fullWidth onPress={() => router.push("/practice")}
              icon={<Icon name="volume-2" size={26} color="#fff" />}>
              Practise words
            </Button>
            <Button variant="success" size="lg" fullWidth onPress={() => router.push("/test")}
              icon={<Icon name="pencil" size={24} color="#fff" />}>
              Take the test
            </Button>
          </>
        )}
        {!hasWords && dict && (
          <Button variant="primary" size="lg" fullWidth onPress={() => router.push("/dictation")}
            icon={<Icon name="ear" size={24} color="#fff" />}>
            Start dictation
          </Button>
        )}
        {!hasWords && !dict && (
          <Text style={styles.empty}>No words this week.</Text>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 24 },
  brand: { fontFamily: theme.font.display.bold, fontSize: 24, color: theme.color.textStrong },
  hello: { fontFamily: theme.font.body.bold, fontSize: 16, color: theme.color.textMuted },
  chooseLabel: { fontFamily: theme.font.body.black, fontSize: 12, letterSpacing: 1, color: theme.color.textMuted, marginTop: 16, marginBottom: 8 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  weekChip: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: "rgba(255,255,255,0.16)", borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12,
  },
  weekChipText: { fontFamily: theme.font.body.black, fontSize: 13, color: "#fff" },
  theme: { fontFamily: theme.font.display.bold, fontSize: 30, color: "#fff", lineHeight: 32 },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 },
  learned: { fontFamily: theme.font.body.black, fontSize: 13, color: theme.color.gold300 },
  dictCard: { marginTop: 14, flexDirection: "row", alignItems: "center", gap: 14 },
  dictIcon: { width: 44, height: 44, borderRadius: theme.radius.md, backgroundColor: theme.color.brandTint, alignItems: "center", justifyContent: "center" },
  dictTitle: { fontFamily: theme.font.display.semibold, fontSize: 18, color: theme.color.textStrong },
  dictSub: { fontFamily: theme.font.body.bold, fontSize: 13, color: theme.color.textMuted, marginTop: 2 },
  empty: { fontFamily: theme.font.body.bold, fontSize: 15, color: theme.color.textMuted, textAlign: "center" },
});
