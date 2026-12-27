import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
export type CreateScreen = {
  step: 1 | 2 | 3;
  photoId?: string;
  picker?: "category" | "brand" | "size" | "color" | "city";
  path?: string[];
  depth?: number;
};
const KEY = "__rrobaCreate";
/** Same-URL history entries keep browser back local to this create-only flow. */
export function useCreateNavigation() {
  const { history } = useRouter();
  const [screen, setScreen] = useState<CreateScreen>({ step: 1 });
  const current = useRef(screen);
  current.current = screen;
  useEffect(() => {
    history.replace(history.location.href, { ...history.location.state, [KEY]: { step: 1 } });
    history.flush();
    const pop = () => {
      const next = window.history.state?.[KEY] as CreateScreen | undefined;
      if (next) setScreen(next);
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  const go = (next: CreateScreen) => {
    history.push(history.location.href, { ...history.location.state, [KEY]: next });
    history.flush();
    setScreen(next);
  };
  const back = () => history.back();
  const closePicker = () => history.go(-(current.current.depth ?? 1));
  return { screen, go, back, closePicker };
}
