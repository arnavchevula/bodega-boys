import { Annotations } from "@/lib/types";
import ComposeAnnotation from "./ComposeAnnotation";
import AnnotationItem from "./AnnotationItem";
import { useAuthUserId } from "@/lib/use-auth";
function PanelBody({
  annotations,
  utterance,
}: {
  annotations: Annotations[];
  utterance: string;
}) {
  const userId = useAuthUserId();
  return (
    <div>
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
