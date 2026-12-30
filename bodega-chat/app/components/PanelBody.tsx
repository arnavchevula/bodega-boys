import { Annotations } from "@/lib/types";
import ComposeAnnotation from "./ComposeAnnotation";
import AnnotationItem from "./AnnotationItem";
import { useAuthUserId } from "@/lib/use-auth";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSearchParams, usePathname, useRouter } from "next/navigation";

function PanelBody({
  annotations,
  utterance,
}: {
  annotations: Annotations[];
  utterance: string;
}) {
  const userId = useAuthUserId();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const dismissAnnotationPanel = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("u");
    const queryString = params.toString();
    const newUrl = queryString ? `${pathname}?${queryString}` : pathname;

    router.replace(newUrl, { scroll: false });
  };
  return (
    <div className="px-2 lg:px-0">
      <div className="flex justify-end">
        <Button
          className="bg-transparent hover:bg-transparent hover:scale-105"
          onClick={() => {
            dismissAnnotationPanel();
          }}
        >
          <X size={20} className="text-slate-800" />
        </Button>
      </div>
      <div className="text-sm">{utterance?.text}</div>
      {annotations.length > 0 && (
        <div className="mt-2">
          {annotations.map((annotation) => (
            <AnnotationItem
              key={annotation.id}
              annotation={annotation}
              userId={userId}
            />
          ))}
        </div>
      )}
      <ComposeAnnotation utterance={utterance} />
    </div>
  );
}

export default PanelBody;
