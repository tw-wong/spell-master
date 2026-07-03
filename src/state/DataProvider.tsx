import { useCallback, useEffect, useState } from "react";
import { fetchSpellingData } from "@/lib/dataSource";
import { setSpellingData } from "@/data/words";
import { LoadingScreen } from "@/screens/LoadingScreen";

type Status = "loading" | "error" | "ready";

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const raw = await fetchSpellingData();
      setSpellingData(raw);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (status === "loading") return <LoadingScreen state="loading" />;
  if (status === "error") return <LoadingScreen state="error" onRetry={load} />;
  return <>{children}</>;
}
