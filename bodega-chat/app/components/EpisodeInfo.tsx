"use client";

import {
  Book,
  Quote as QuoteIcon,
  Users,
  Music,
  Share,
  Clock,
  Newspaper,
  Lightbulb,
} from "lucide-react";
import {
  getBorderColor,
  getInitials,
  images,
  getMediaReferenceColor,
  getAdviceColor,
} from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import InfoSection from "@/app/components/InfoSection";
import type {
  Story,
  MediaReference,
  Quote,
  CharacterAppearance,
  NewsReference,
  Advice,
} from "@/lib/types";

export default function EpisodeInfo({
  stories,
  quotes,
  characters,
  media_references,
  news_references,
  advice,
}: {
  stories: Story[];
  quotes: Quote[];
  characters: CharacterAppearance[];
  media_references: MediaReference[];
  news_references: NewsReference[];
  advice: Advice[];
}) {
  return (
    <div className="flex flex-col items-center justify-center lg:grid lg:grid-cols-3 lg:gap-4 lg:w-full lg:items-start">
      {/* Desktop: each column stacks independently so expanding a card only
          pushes down its own column. Mobile: `contents` dissolves the wrapper
          and the order-* classes restore the original single-column order. */}
      <div className="contents lg:flex lg:flex-col lg:gap-4">
        <InfoSection
          id="stories"
          title="Stories"
          icon={<Book />}
          count={stories.length}
          className="order-1 lg:order-none"
        >
          {stories?.map((story) => (
            <div
              key={story.id}
              className={`mb-2 hover:bg-slate-100 transition duration-300 rounded-md p-2`}
            >
              <div
                className={`flex justify-between items-center border-l-2 ${getBorderColor(story.speaker)} pl-2`}
              >
                <div className="flex items-center gap-2">
                  <Avatar className="size-8">
                    <AvatarImage
                      src={images[story.speaker as keyof typeof images]?.src}
                      alt={story.speaker}
                    />
                    <AvatarFallback>
                      {getInitials(story.speaker)}
                    </AvatarFallback>
                  </Avatar>
                  <h2 className="italic text-neutral-700 font-bold tracking-tight text-base">
                    {story?.speaker}
                  </h2>{" "}
                </div>

                <span className="text-slate-500 text-sm underline">
                  {new Date(story.start_ms).toISOString().substr(11, 8)} -{" "}
                  {new Date(story.end_ms).toISOString().substr(11, 8)}
                </span>
              </div>

              <p className="text-slate-600 text-sm mt-2">{story.summary}</p>
            </div>
          ))}
        </InfoSection>

        <InfoSection
          id="characters"
          title="Characters Appearances"
          icon={<Users />}
          count={characters.length}
          className="order-4 lg:order-none"
        >
          {characters?.map((appearance) => (
            <div key={appearance.id} className="mb-2">
              <div className="flex justify-between items-center">
                <h4 className="text-md font-semibold">
                  {appearance.character_id?.name}
                </h4>
                <span className="text-slate-500 text-sm flex items-center underline gap-2">
                  {new Date(appearance.start_ms).toISOString().substr(11, 8)} -
                  {new Date(appearance.end_ms).toISOString().substr(11, 8)}
                  <Clock size={16} />
                </span>
              </div>
              <p>{appearance.character_id?.description}</p>
              <p className="text-slate-500 text-sm">{appearance.context}</p>
            </div>
          ))}
        </InfoSection>
      </div>

      <div className="contents lg:flex lg:flex-col lg:gap-4">
        <InfoSection
          id="quotes"
          title="Quotes"
          icon={<QuoteIcon />}
          count={quotes.length}
          className="order-2 lg:order-none"
        >
          {quotes?.map((quote) => (
            <div
              key={quote.id}
              className="mb-2 hover:bg-slate-100 transition duration-300 rounded-md p-2"
            >
              <div
                className={`flex justify-between gap-2 border-l-2 ${getBorderColor(quote.speaker)} pl-2`}
              >
                <div className="flex items-center gap-2">
                  <Avatar className="size-8">
                    <AvatarImage
                      src={images[quote.speaker as keyof typeof images]?.src}
                      alt={quote.speaker}
                    />
                    <AvatarFallback>
                      {getInitials(quote.speaker)}
                    </AvatarFallback>
                  </Avatar>
                  <h2
                    className={`italic text-neutral-700 font-bold tracking-tight text-bas`}
                  >
                    {quote.speaker}{" "}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 text-sm underline">
                    {new Date(quote.start_ms).toISOString().substr(11, 8)}
                  </span>
                  <Share
                    size="24"
                    className="hover:bg-slate-50 rounded-xl p-1 transition duration-300 cursor-pointer"
                  />
                </div>
              </div>
              <div className="flex justify-between">
                <p className="text-slate-600 text-sm italic  hover:underline transition duration-300 mt-2">
                  &quot;{quote.quote}&quot;
                </p>
              </div>
            </div>
          ))}
        </InfoSection>

        <InfoSection
          id="media_references"
          title="Media References"
          icon={<Music />}
          count={media_references.length}
          className="order-5 lg:order-none"
        >
          {media_references?.map((reference) => (
            <div key={reference.id} className="mb-2">
              <div className="flex justify-between items-center border-l-2 pl-2">
                <div className="flex items-center gap-2">
                  <div className="text-slate-700 text-base italic">
                    &quot;{reference.title}&quot;
                  </div>
                  <div
                    className={`text-sm font-semibold border border-2 border-slate-300 px-2 py-1 rounded-xl uppercase tracking-wide ${getMediaReferenceColor(reference.media_type)}`}
                  >
                    {reference.media_type}{" "}
                  </div>
                </div>
                <span className="text-slate-500 text-sm">
                  {new Date(reference.start_ms).toISOString().substr(11, 8)}
                </span>
              </div>
            </div>
          ))}
        </InfoSection>
      </div>

      <div className="contents lg:flex lg:flex-col lg:gap-4">
        <InfoSection
          id="advice"
          title="Advice"
          icon={<Lightbulb />}
          count={advice.length}
          className="order-3 lg:order-none"
        >
          {advice?.map((tip) => (
            <div
              key={tip.id}
              className="mb-2 hover:bg-slate-100 transition duration-300 rounded-md p-2"
            >
              <div
                className={`flex justify-between items-center gap-2 border-l-2 ${getBorderColor(tip.speaker)} pl-2`}
              >
                <div className="flex items-center gap-2">
                  <Avatar className="size-8">
                    <AvatarImage
                      src={images[tip.speaker as keyof typeof images]?.src}
                      alt={tip.speaker}
                    />
                    <AvatarFallback>{getInitials(tip.speaker)}</AvatarFallback>
                  </Avatar>
                  <h2 className="italic text-neutral-700 font-bold tracking-tight text-base">
                    {tip.speaker}
                  </h2>
                  <div
                    className={`text-sm font-semibold border border-2 border-slate-300 px-2 py-1 rounded-xl uppercase tracking-wide ${getAdviceColor(tip.category)}`}
                  >
                    {tip.category}
                  </div>
                  {!tip.is_serious && (
                    <div className="text-xs font-semibold border-2 border-slate-300 text-slate-500 px-2 py-1 rounded-xl uppercase tracking-wide">
                      bit
                    </div>
                  )}
                </div>
                <span className="text-slate-500 text-sm underline">
                  {new Date(tip.start_ms).toISOString().substr(11, 8)} -{" "}
                  {new Date(tip.end_ms).toISOString().substr(11, 8)}
                </span>
              </div>
              <p className="text-slate-700 text-sm font-semibold mt-2">
                {tip.advice}
              </p>
              {tip.quote && (
                <p className="text-slate-600 text-sm italic mt-1">
                  &quot;{tip.quote}&quot;
                </p>
              )}
              {tip.context && (
                <p className="text-slate-500 text-sm mt-1">{tip.context}</p>
              )}
            </div>
          ))}
        </InfoSection>

        <InfoSection
          id="news_references"
          title="News References"
          icon={<Newspaper />}
          count={news_references.length}
          className="order-6 lg:order-none"
        >
          {news_references?.map((reference) => (
            <div key={reference.id} className="mb-2">
              <div className="flex justify-between items-baseline border-l-2 pl-2">
                <div className="flex flex-col gap-2 max-w-[70%]">
                  <div className="text-slate-700 text-base italic hover:underline transition duration-300 font-semibold">
                    {reference.headline}
                  </div>
                  <div className="text-slate-500 text-sm">
                    {reference.summary}
                  </div>
                </div>
                <span className="text-slate-500 text-sm flex items-center gap-2">
                  {new Date(reference.start_ms).toISOString().substr(11, 8)} -{" "}
                  {new Date(reference.end_ms).toISOString().substr(11, 8)}
                  <Clock size={16} />
                </span>
              </div>
            </div>
          ))}
        </InfoSection>
      </div>
    </div>
  );
}
