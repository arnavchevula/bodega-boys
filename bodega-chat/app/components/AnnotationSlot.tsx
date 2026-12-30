"use client";
import { useSearchParams } from "next/navigation";
import EpisodeToc from "./EpisodeToc";
import AnnotationPanel from "./AnnotationPanel";
import { useAnnotations } from "./AnnotationsProvider";
export default function AnnotationSlot({
  utterances,
}: {
  utterances: [{ id: string; text: string; speaker: string; start_ms: number }];
}) {
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("u");
  const { annotations } = useAnnotations();

  return (
    <div className="flex flex-col gap-2 sticky top-16">
      {selectedId ? (
        <AnnotationPanel
          utterance={utterances.filter((u) => u.id === selectedId)[0]}
          annotations={annotations.filter((a) => a.utterance_id === selectedId)}
        />
      ) : (
        <div className="hidden lg:block">
          <EpisodeToc />
        </div>
      )}
    </div>
  );
}
