import { memo } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getBorderColor, getInitials, images } from "@/lib/utils";
import { Annotations, Utterances } from "@/lib/types";

export default memo(function UtteranceRow({
  utterance,
  isSelected,
  onSelect,
  youtubeID,
  annotationCount,
}: {
  utterance: Utterances;
  isSelected: boolean;
  onSelect: (id: string) => void;
  youtubeID: string;
  annotationCount: number;
}) {
  console.log("utteranceRow render");
  return (
    <div>
      <div
        className={`flex items-center justify-between border-l-2 ${getBorderColor(utterance.speaker)} pl-2 `}
      >
        <div className="flex items-center gap-2">
          <Avatar className="size-8">
            <AvatarImage
              src={images[utterance.speaker as keyof typeof images]?.src}
              alt={utterance.speaker}
            />
            <AvatarFallback>{getInitials(utterance.speaker)}</AvatarFallback>
          </Avatar>
          <h2 className="italic text-neutral-700 font-bold tracking-tight text-xl">
            {utterance?.speaker}
          </h2>{" "}
        </div>

        <a
          className="underline"
          target="_blank"
          href={`https://youtube.com/watch?v=${youtubeID}&t=${Math.floor(utterance.start_ms / 1000)}`}
        >
          <div className="text-sm">
            {Math.floor(utterance.start_ms / 3600000) % 24}:
            {Math.floor(utterance.start_ms / 60000) % 60}:
            {Math.floor(utterance.start_ms / 1000) % 60}
          </div>
        </a>
      </div>
      <div className="text-sm px-4 py-1">
        <div
          className={`${isSelected || annotationCount > 0 ? "bg-gray-200" : "hover:bg-gray-200"} transition duration-300`}
          onClick={() => onSelect(utterance.id)}
        >
          {utterance.text}
        </div>
      </div>
    </div>
  );
});
