import { createContext, useContext, useRef, useState, type PropsWithChildren } from "react";
import type { PriceTagReading } from "@/features/field-price/price-tag-service";
import { defaults, type Preferences } from "./strategies";
import type { CartItem } from "./cart-service";

export type PlanRequest = { preferences: Preferences; ai: boolean; items?: CartItem[] };

function useSessionState() {
  const [preferences, setPreferences] = useState(defaults);
  // Only the next plan screen receives consent, for the exact items on the button.
  const pendingRef = useRef<PlanRequest | null>(null);
  const [reading, setReading] = useState<{ key: string; tag?: PriceTagReading } | null>(null);
  function begin(pref: Preferences, ai: boolean, items: CartItem[]) {
    setPreferences(pref);
    pendingRef.current = { preferences: pref, ai, items };
    setReading(null);
  }
  return { preferences, setPreferences, pendingRef, begin, reading, setReading };
}
const Context = createContext<ReturnType<typeof useSessionState> | null>(null);

export function PlanSession({ children }: PropsWithChildren) {
  const value = useSessionState();
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function usePlanSession() {
  const value = useContext(Context);
  if (!value) throw Error("Missing plan session");
  return value;
}
