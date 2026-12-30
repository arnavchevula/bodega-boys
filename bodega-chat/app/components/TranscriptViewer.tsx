"use client";
import { useCallback, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import UtteranceRow from "../components/UtteranceRow";
import { getBorderColor, getInitials, images, getWordCount } from "@/lib/utils";
import { supabase } from "@/lib/db";
import type { Episodes, Utterances, Annotations } from "@/lib/types";
import { useAnnotations } from "./AnnotationsProvider";

function selectUtterance(id: string) {
  window.history.pushState(null, "", `?u=${id}`);
}
export default function TranscriptViewer({
  utterances,
  episode,
  activeHosts,
  full_transcript,
}: {
  utterances: Utterances[];
  episode: Episodes;
  activeHosts: string[];
  full_transcript: string;
}) {
  const [transcript, setTranscript] = useState(utterances);
  const [activeSpeaker, setActiveSpeaker] = useState<string>("");
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("u");
  const { annotations } = useAnnotations();

  const annotationCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of annotations) {
      map.set(a.utterance_id, (map.get(a.utterance_id) || 0) + 1);
    }
    return map;
  }, [annotations]);

  return (
    <div className=" p-4 rounded-md" id={"transcript"}>
      <div className="flex items-end justify-between gap-2 mb-2 lg:flex-row flex-col lg:items-center">
        <div className="flex items-center gap-2">
          <Button
            onClick={() => {
              setTranscript(utterances);
              setActiveSpeaker("");
            }}
            className={activeSpeaker === null ? "bg-blue-500 text-white" : ""}
          >
            Show All
          </Button>
          {activeHosts.map((speaker) => {
            return (
              <Button
                onClick={() => {
                  setTranscript(
                    utterances.filter((u) => u.speaker === speaker),
                  );
                  setActiveSpeaker(speaker);
                }}
                key={speaker}
                className={
                  activeSpeaker === speaker ? "bg-blue-500 text-white" : ""
                }
              >
                {speaker}
              </Button>
            );
          })}
        </div>

        <div className="flex flex-col items-end">
          <h3 className="text-3xl  font-bold uppercase tracking-wide">
            {getWordCount(full_transcript)}
          </h3>
          <div className="text-neutral-400 font-semibold uppercase tracking-tight text-sm sm:text-base">
            {" "}
            Words
          </div>
        </div>
      </div>
      <ScrollArea className="h-screen w-full rounded-md mt-2">
        {transcript?.map((utterance, index) => {
          return (
            <div
              key={utterance.id}
              // content-visibility lets the browser skip off-screen rows; with
              // ~1000 rows, hit-testing them all made page scrolling choppy.
              className="text-lg fadeIn [content-visibility:auto] [contain-intrinsic-size:auto_80px]"
              // Only stagger the first rows; an uncapped delay kept ~1000
              // animations starting for minutes after load and made scrolling choppy.
              style={{
                opacity: 0,
                animationDelay: `${Math.min(index, 15) * 0.05}s`,
              }}
            >
              <UtteranceRow
                utterance={utterance}
                annotationCount={annotationCount.get(utterance.id) || 0}
                isSelected={utterance.id === selectedId}
                onSelect={selectUtterance}
                youtubeID={episode.youtube_id}
              />
            </div>
          );
        })}
      </ScrollArea>
    </div>
  );
}
