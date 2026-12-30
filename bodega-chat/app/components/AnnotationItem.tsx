import { Textarea } from "@/components/ui/textarea";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { Annotations } from "@/lib/types";
import { getRelativeTime } from "@/lib/utils";
import { Pencil, Trash } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useAnnotations } from "./AnnotationsProvider";
function AnnotationItem({
  annotation,
  userId,
}: {
  annotation: Annotations;
  userId: string | null;
}) {
  console.log("annotation", annotation);
  console.log("userId", userId);
  const [editAnnotationMode, setEditAnnotationMode] = useState(false);
  const [editAnnotationData, setEditAnnotationData] = useState(annotation.body);
  const supabase = getBrowserSupabase();
  const router = useRouter();
  const { dispatch } = useAnnotations();
  const editAnnotation = () => {
    console.log("edit annotation", annotation.id);
    setEditAnnotationMode(true);
  };
  const updateAnnotation = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    console.log("update annotation", annotation.id);
    const { data, error } = await supabase
      .from("annotations")
      .update({
        body: editAnnotationData,
      })
      .eq("id", annotation.id)
      .select("*")
      .single();
    if (error) {
      console.error(error);
      return;
    }
    setEditAnnotationMode(false);
    console.log("return update row: ", data);
    dispatch({ type: "updated", annotation: data });
  };
  const deleteAnnotation = async () => {
    console.log("delete annotation", annotation.id);
    const { data, error } = await supabase
      .from("annotations")
      .delete()
      .eq("id", annotation.id)
      .single();
    if (error) {
      console.error(error);
      return;
    }
    dispatch({ type: "deleted", id: annotation.id });
  };
  return (
    <div key={annotation.id}>
      <div className="flex gap-2 mt-2 justify-between">
        {!editAnnotationMode && (
          <div className="text-sm">{annotation.body}</div>
        )}
        {editAnnotationMode && (
          <form onSubmit={updateAnnotation}>
            <Textarea
              value={editAnnotationData}
              placeholder="Type your message here."
              onChange={(e) => setEditAnnotationData(e.target.value)}
            />
            <Button type="submit" className="mt-2">
              Edit Annotation
            </Button>
          </form>
        )}
        {userId === annotation.author_id?.id && (
          <div className="flex gap-2">
            <button
              className="text-slate-500 hover:text-slate-700"
              onClick={editAnnotation}
            >
              <Pencil size={16} />
            </button>
            <button
              className="text-slate-500 hover:text-slate-700"
              onClick={() => {
                deleteAnnotation();
              }}
            >
              <Trash size={16} />
            </button>
          </div>
        )}
      </div>
      <div className="flex gap-2 text-xs text-slate-400">
        <div>{annotation.author_id?.username}</div>
        <div className="text-slate-500">
          {getRelativeTime(annotation.created_at)}
        </div>
      </div>
    </div>
  );
}

export default AnnotationItem;
