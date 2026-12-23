"use client";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { useMediaQuery } from "@/lib/use-media-query";
import { useSearchParams } from "next/dist/client/components/navigation";
import { Annotations } from "@/lib/types";
import PanelBody from "./PanelBody";
export default function AnnotationPanel({
  utterance,
  annotations,
}: {
  utterance: any;
  annotations: Annotations[];
}) {
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("u");
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  return (
    <div
      tabIndex={0}
      className="focus:outline-red-100 focus:outline-offset-2 focus:outline-2 flex flex-col items-center"
    >
      <div className="hidden lg:block">
        <PanelBody annotations={annotations} utterance={utterance} />
      </div>
      {isDesktop ? null : (
        <div className="lg:hidden">
          <Drawer
            open={!!selectedId}
            onOpenChange={(next) => {
              /* 
              next here represents what the drawer is going to, so passing in next = false means 
            we are moving from open (true) -> close (false) and we need to clear the url. 
            we don't have to worry about next = true bc that is set with selectedId
            */
              if (!next)
                window.history.pushState(null, "", window.location.pathname);
            }}
          >
            <DrawerContent className="h-full">
              <PanelBody annotations={annotations} utterance={utterance} />
            </DrawerContent>
          </Drawer>
        </div>
      )}
    </div>
  );
}
