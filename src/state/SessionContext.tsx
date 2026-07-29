import React, { createContext, useContext, useMemo, useState, useCallback } from "react";
import {
  currentWeekNumber, getWeek, getDictation,
  setLanguage as storeSetLanguage, getLanguages, getDefaultLanguage,
  Week, LangMeta,
} from "@/data/words";
import { Status } from "@/lib/score";
import { DictationStatus, DictationDetail } from "@/lib/dictation";

type Session = {
  language: string;
  languages: LangMeta[];
  setLanguage: (id: string) => void;
  weekNumber: number;
  week: Week;
  setWeekNumber: (n: number) => void;
  statuses: Status[];
  setStatuses: React.Dispatch<React.SetStateAction<Status[]>>;
  index: number;
  setIndex: React.Dispatch<React.SetStateAction<number>>;
  dictationIndex: number;
  setDictationIndex: React.Dispatch<React.SetStateAction<number>>;
  dictationStatuses: DictationStatus[];
  setDictationStatuses: React.Dispatch<React.SetStateAction<DictationStatus[]>>;
  dictationDetails: (DictationDetail | null)[];
  setDictationDetails: React.Dispatch<React.SetStateAction<(DictationDetail | null)[]>>;
  resetDictation: () => void;
};

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState(getDefaultLanguage());
  const languages = useMemo(() => getLanguages(), []);
  const [weekNumber, setWeekNumberRaw] = useState(currentWeekNumber);
  // Derived directly each render so it always reflects the CURRENT language + week
  // (getWeek reads the store's current language). `language` is a dep of the value
  // memo below, so a language switch re-renders and re-derives this. Deliberately not
  // memoised on [weekNumber] alone — that would go stale when only the language changes.
  const week = getWeek(weekNumber);

  const [statuses, setStatuses] = useState<Status[]>(() => week.words.map(() => null));
  const [index, setIndex] = useState(0);

  const [dictationIndex, setDictationIndex] = useState(0);
  const [dictationStatuses, setDictationStatuses] = useState<DictationStatus[]>(
    () => getDictation(weekNumber).map(() => null),
  );
  const [dictationDetails, setDictationDetails] = useState<(DictationDetail | null)[]>(
    () => getDictation(weekNumber).map(() => null),
  );

  const resetDictation = useCallback(() => {
    const d = getDictation(weekNumber);
    setDictationStatuses(d.map(() => null));
    setDictationDetails(d.map(() => null));
    setDictationIndex(0);
  }, [weekNumber]);

  const applyWeek = useCallback((n: number) => {
    setWeekNumberRaw(n);
    setStatuses(getWeek(n).words.map(() => null));
    setIndex(0);
    const d = getDictation(n);
    setDictationStatuses(d.map(() => null));
    setDictationDetails(d.map(() => null));
    setDictationIndex(0);
  }, []);

  const setWeekNumber = useCallback((n: number) => applyWeek(n), [applyWeek]);

  const setLanguage = useCallback((id: string) => {
    storeSetLanguage(id);               // store now reflects the new language
    setLanguageState(id);
    // getWeek reads the new current language: it returns the same week if the language
    // has it, otherwise falls back to that language's first week — so .week is the clamp.
    applyWeek(getWeek(weekNumber).week);
  }, [weekNumber, applyWeek]);

  const value = useMemo(
    () => ({
      language, languages, setLanguage,
      weekNumber, week, setWeekNumber,
      statuses, setStatuses, index, setIndex,
      dictationIndex, setDictationIndex,
      dictationStatuses, setDictationStatuses,
      dictationDetails, setDictationDetails,
      resetDictation,
    }),
    [language, languages, setLanguage, weekNumber, week, setWeekNumber, statuses, index, dictationIndex, dictationStatuses, dictationDetails, resetDictation],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used within SessionProvider");
  return v;
}
