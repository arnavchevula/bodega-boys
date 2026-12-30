"use client";
import { Annotations } from "@/lib/types";
import { createContext, useContext, useMemo, useReducer } from "react";
type Action =
  | { type: "added"; annotation: Annotations }
  | { type: "updated"; annotation: Annotations }
  | { type: "deleted"; id: string };
function annotationsReducer(
  state: Annotations[],
  action: Action,
): Annotations[] {
  switch (action.type) {
    case "added":
      return [action.annotation, ...state];
    case "updated":
      return state.map((a) =>
        a.id === action.annotation.id ? action.annotation : a,
      );
    case "deleted":
      return state.filter((a) => a.id !== action.id);
  }
}

const AnnotationsContext = createContext<{
  annotations: Annotations[];
  dispatch: React.Dispatch<Action>;
} | null>(null);

export function AnnotationsProvider({
  initial,
  children,
}: {
  initial: Annotations[];
  children: React.ReactNode;
}) {
  const [annotations, dispatch] = useReducer(annotationsReducer, initial);
  const value = useMemo(() => ({ annotations, dispatch }), [annotations]);
  return <AnnotationsContext value={value}>{children}</AnnotationsContext>;
}

export function useAnnotations() {
  const ctx = useContext(AnnotationsContext);
  if (!ctx)
    throw new Error("useAnnotations must be used inside AnnotationsProvider");
  return ctx;
}
