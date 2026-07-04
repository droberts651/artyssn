import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle } from "lucide-react";
import { getErrorMessage } from "@/lib/errorUtils";

type HistoryRound = {
  question: string;
  askedAt: string | null;
  reply: string | null;
  repliedAt: string | null;
};

type Context = {
  applicantName: string;
  question: string;
  alreadyReplied: boolean;
  existingReply: string | null;
  repliedAt: string | null;
  history: HistoryRound[];
};

const ArtistApplicationReplyPage = () => {
  const [searchParams] = useSearchParams();
  const applicationId = searchParams.get("id");
  const token = searchParams.get("token");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [context, setContext] = useState<Context | null>(null);
  const [reply, setReply] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!applicationId || !token) {
      setError("This link is missing some information. Please use the link from your email.");
      setLoading(false);
      return;
    }

    supabase.functions
      .invoke("get-application-reply-context", { body: { applicationId, token } })
      .then(({ data, error: fnError }) => {
        if (fnError || data?.error) {
          setError(data?.error || getErrorMessage(fnError, "This link is no longer valid."));
        } else {
          setContext(data as Context);
        }
      })
      .finally(() => setLoading(false));
  }, [applicationId, token]);

  const handleSubmit = async () => {
    if (!reply.trim() || !applicationId || !token) return;
    setSubmitting(true);
    try {
      const { data, error: fnError } = await supabase.functions.invoke("submit-application-reply", {
        body: { applicationId, token, reply: reply.trim() },
      });
      if (fnError || data?.error) {
        throw new Error(data?.error || getErrorMessage(fnError));
      }
      setSubmitted(true);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't send your reply. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EEF5F8] flex items-center justify-center px-4 py-12">
      <div className="bg-white rounded-2xl shadow-sm border border-[#C2E0EA] max-w-md w-full p-8">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-semibold text-[#1A4A5C] tracking-tight">Artyssn</h1>
          <p className="text-sm text-gray-500 mt-1">Your artist application</p>
        </div>

        {!loading && !error && context && context.history.length > 0 && (
          <div className="mb-5 space-y-3">
            {context.history.map((round, i) => (
              <div key={i} className="pl-3 border-l-2 border-gray-200 space-y-1">
                <p className="text-xs text-gray-500">"{round.question}"</p>
                {round.reply && (
                  <p className="text-xs text-gray-600 whitespace-pre-wrap">You replied: {round.reply}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="animate-spin text-[#4A90A4]" size={24} />
          </div>
        ) : error ? (
          <p className="text-sm text-red-600 text-center">{error}</p>
        ) : !context ? null : submitted || context.alreadyReplied ? (
          <div className="text-center space-y-3">
            <CheckCircle className="mx-auto text-emerald-500" size={32} />
            <p className="text-sm text-gray-700 font-medium">
              {submitted ? "Thanks — your reply has been sent." : "You already replied to this question."}
            </p>
            <p className="text-xs text-gray-500">
              We'll be in touch once we've finished reviewing your application.
            </p>
            {(submitted ? reply : context.existingReply) && (
              <div className="bg-[#EEF5F8] rounded-lg p-3 text-left mt-4">
                <p className="text-xs font-medium text-gray-500 mb-1">Your reply</p>
                <p className="text-sm text-gray-700 whitespace-pre-wrap">
                  {submitted ? reply : context.existingReply}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Hi {context.applicantName}, we had one question about your application:
            </p>
            <div className="bg-[#EEF5F8] rounded-lg p-4 border-l-3 border-[#4A90A4]">
              <p className="text-sm text-[#1A4A5C] italic leading-relaxed">"{context.question}"</p>
            </div>
            <div>
              <textarea
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Type your answer here..."
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-[#4A90A4] placeholder:text-gray-300"
                rows={5}
                autoFocus
              />
            </div>
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={!reply.trim() || submitting}
              className="w-full bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
            >
              {submitting
                ? <><Loader2 size={14} className="mr-2 animate-spin" /> Sending...</>
                : "Send reply"
              }
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ArtistApplicationReplyPage;
