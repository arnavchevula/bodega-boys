import { useRef, useState } from "react";
import { CirclePlus } from "lucide-react";
import { Turnstile, TurnstileInstance } from "@marsidev/react-turnstile";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import { useAuthUserId } from "@/lib/use-auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAnnotations } from "./AnnotationsProvider";

function ComposeAnnotation({ utterance }: { utterance: any }) {
  const [compose, setCompose] = useState(false);
  const [needsCaptcha, setNeedsCaptcha] = useState(false);
  const userId = useAuthUserId();
  const turnstileRef = useRef<TurnstileInstance | null>(null);
  const [annotation, setAnnotation] = useState<string>("");
  const supabase = getBrowserSupabase();
  const { dispatch } = useAnnotations();

  const sendCaptcha = async (token: string) => {
    if (token) {
      const { data, error } = await supabase.auth.signInAnonymously({
        options: { captchaToken: token },
      });
      setNeedsCaptcha(false);
      setCompose(true);
      if (error) {
        console.error(error);
        setNeedsCaptcha(true);
        setCompose(false);
      }
    }
  };

  const addAnnotation = async () => {
    if (userId) {
      setCompose(true);
    } else {
      setNeedsCaptcha(true);
    }
  };

  const submitAnnotation = async (e: React.FormEvent<HTMLFormElement>) => {
    console.log("submitAnnotation");
    e.preventDefault();
    if (!annotation) return;
    const { data, error } = await supabase
      .from("annotations")
      .insert({
        kind: "note",
        utterance_id: utterance.id,
        body: annotation,
      })
      .select("*")
      .single();
    if (error) {
      console.error(error);
      return;
    }
    setCompose(false);
    console.log("return create row: ", data);

    dispatch({ type: "added", annotation: data });
  };
  return (
    <div>
      {!compose && (
        <div className="flex justify-center gap-2 mt-2">
          <button
            onClick={addAnnotation}
            className="flex items-center gap-2 text-sm text-slate-800 hover:text-slate-500"
          >
            <CirclePlus size={16} />
            Add Annotation
          </button>
        </div>
      )}
      {needsCaptcha && (
        <Turnstile
          ref={turnstileRef}
          siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""}
          onSuccess={sendCaptcha}
        />
      )}

      {compose && (
        <div className="grid w-full gap-2 mt-2">
          <form onSubmit={submitAnnotation}>
            <Textarea
              placeholder="Type your message here."
              onChange={(e) => setAnnotation(e.target.value)}
            />
            <Button
              type="submit"
              className="mt-2 bg-sky-600 text-white hover:bg-sky-700"
            >
              Add Annotation
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}

export default ComposeAnnotation;
