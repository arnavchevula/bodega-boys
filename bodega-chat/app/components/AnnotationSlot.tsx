"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import EpisodeToc from "./EpisodeToc";
import AnnotationPanel from "./AnnotationPanel";
import { Annotations } from "@/lib/types";
export default function AnnotationSlot({
  utterances,
  annotations,
}: {
  utterances: [{ id: string; text: string; speaker: string; start_ms: number }];
  annotations: Annotations;
}) {
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("u");
  console.log(utterances?.filter((u) => u.id === selectedId)[0]);

  return (
    <div className="flex flex-col gap-2 sticky top-16">
      {selectedId ? (
        <AnnotationPanel
          utterance={utterances.filter((u) => u.id === selectedId)[0]}
          annotations={annotations}
        />
      ) : (
        <div className="hidden lg:block">
          <EpisodeToc />
        </div>
      )}
    </div>
  );
}
