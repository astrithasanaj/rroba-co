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
  const [screen, setScreen] = useState<CreateScreen>({ step: 1 });
  const current = useRef(screen);
  current.current = screen;
  useEffect(() => {
    window.history.replaceState({ ...window.history.state, [KEY]: { step: 1 } }, "");
    const pop = () => {
      const next = window.history.state?.[KEY] as CreateScreen | undefined;
      if (next) setScreen(next);
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  const go = (next: CreateScreen) => {
    window.history.pushState({ ...window.history.state, [KEY]: next }, "");
    setScreen(next);
  };
  const back = () => window.history.back();
  const closePicker = () => window.history.go(-(current.current.depth ?? 1));
  return { screen, go, back, closePicker };
}
