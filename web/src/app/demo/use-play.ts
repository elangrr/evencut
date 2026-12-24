import { useCallback, useEffect, useRef, useState } from "react";
import type { Play, SavedPlay } from "@/lib/demo/play.ts";
import { EMPTY_SCENE, type Scene } from "@/lib/demo/scene.ts";
import type { SavedVisitor } from "@/lib/demo/visitor.ts";

export type Place = "seat" | "offer" | "backer" | "bought" | "sold";
type Saved = { visitor: SavedVisitor; play: SavedPlay; place: Place };

const STORE = "evencut-demo";

/**
 * Holds one run of the demo. It is kept in this tab's session storage, so a
 * reload carries on. That includes Ben's key, which never leaves the browser.
 */
export function usePlay() {
  const [scene, setScene] = useState<Scene>(EMPTY_SCENE);
  const [place, setPlace] = useState<Place>("seat");
  const loading = useRef<Promise<Play> | null>(null);
  const save = useRef<(place?: Place) => void>(() => {});
  const live = useRef(true);

  /** The Stellar code is large, so it loads after the page is on screen. */
  const play = useCallback((): Promise<Play> => {
    loading.current ??= begin(setScene, setPlace, save, live).catch((error: unknown) => {
      loading.current = null;
      throw error;
    });
    return loading.current;
  }, []);

  const goTo = useCallback((next: Place) => {
    setPlace(next);
    save.current(next);
  }, []);

  // A round that was started over may still be finishing. It must not save over the new one.
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [place]);

  return { scene, place, goTo, play };
}

async function begin(
  show: (scene: Scene) => void,
  setPlace: (place: Place) => void,
  save: { current: (place?: Place) => void },
  live: { readonly current: boolean },
): Promise<Play> {
  const [{ Play }, { Visitor }] = await Promise.all([
    import("@/lib/demo/play.ts"),
    import("@/lib/demo/visitor.ts"),
  ]);
  const saved = readSaved();
  const visitor = new Visitor(window.location.origin, saved?.visitor);
  let current: Place = saved?.place ?? "seat";
  const play: Play = new Play(
    visitor,
    (scene) => {
      show(scene);
      save.current();
    },
    saved?.play,
  );
  save.current = (next) => {
    current = next ?? current;
    if (live.current && visitor.saved) writeSaved({ visitor: visitor.saved, play: play.saved, place: current });
  };
  if (saved) {
    show(play.scene);
    setPlace(saved.place);
    // Balances fill in when they arrive. The page works without them.
    play.refresh().catch(() => {});
  }
  return play;
}

function readSaved(): Saved | undefined {
  try {
    const text = sessionStorage.getItem(STORE);
    return text ? (JSON.parse(text) as Saved) : undefined;
  } catch {
    return undefined;
  }
}

function writeSaved(saved: Saved): void {
  try {
    sessionStorage.setItem(STORE, JSON.stringify(saved));
  } catch {
    // Storage can be off. The demo still works, but a reload starts it over.
  }
}

export function forgetPlay(): void {
  try {
    sessionStorage.removeItem(STORE);
  } catch {
    // Nothing was stored.
  }
}
