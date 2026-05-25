import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/lib/auth";
import { supabase } from "@/lib/supabaseClient";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { getErrorMessage } from "@/lib/errorUtils";
import { Bug, Lightbulb, Send, Loader2 } from "lucide-react";

type FeedbackType = "bug" | "feature";

const ArtistFeedbackPage = () => {
  const { user, profile } = useAuthStore();
  const navigate = useNavigate();
  const [type, setType] = useState<FeedbackType>("bug");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!title.trim() || !description.trim()) {
      toast({ title: "Please fill in all fields", variant: "destructive" });
      return;
    }
    if (!user) {
      navigate("/auth");
      return;
    }

    setIsSubmitting(true);
    try {
      if (type === "bug") {
        const { error } = await supabase.from("feedback_submissions").insert({
          user_id: user.id,
          submitter_name: profile?.full_name || null,
          title,
          description,
          status: "open",
        });
        if (error) throw error;
        toast({ title: "Bug report submitted", description: "The Artyssn team will look into it." });
        setTitle("");
        setDescription("");
      } else {
        const { error } = await supabase.from("forum_posts").insert({
          title,
          content: description,
          author_id: user.id,
          is_question: false,
          is_feature_request: true,
        });
        if (error) throw error;
        toast({ title: "Feature request posted", description: "It's now on the Artist Forum for others to upvote." });
        navigate("/artist/forum");
      }
    } catch (err) {
      toast({
        title: "Failed to submit",
        description: getErrorMessage(err),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-xl">

          <h1 className="text-3xl font-bold text-[#4A90A4] mb-2">Submit Feedback</h1>
          <p className="text-gray-500 mb-8">Found a bug? Have an idea? Let us know.</p>

          {/* Type toggle */}
          <div className="flex gap-3 mb-8">
            {(["bug", "feature"] as FeedbackType[]).map((t) => (
              <button
                key={t}
                onClick={() => setType(t)}
                className={`flex-1 flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${
                  type === t
                    ? "border-[#4A90A4] bg-[#EEF5F8]"
                    : "border-gray-200 bg-white hover:border-gray-300"
                }`}
              >
                {t === "bug" ? (
                  <Bug className={`h-6 w-6 ${type === t ? "text-[#4A90A4]" : "text-gray-400"}`} />
                ) : (
                  <Lightbulb className={`h-6 w-6 ${type === t ? "text-[#4A90A4]" : "text-gray-400"}`} />
                )}
                <div className="text-center">
                  <p className={`text-sm font-semibold ${type === t ? "text-[#4A90A4]" : "text-gray-600"}`}>
                    {t === "bug" ? "Bug Report" : "Feature Request"}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {t === "bug" ? "Something isn't working" : "An idea for something new"}
                  </p>
                </div>
              </button>
            ))}
          </div>

          {type === "feature" && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 text-sm text-amber-700">
              Your feature request will be posted publicly on the <strong>Artist Forum</strong> so other artists can upvote it.
            </div>
          )}

          <div className="bg-white rounded-xl border border-gray-100 p-6 space-y-5">
            <div>
              <Label htmlFor="fb-title">
                {type === "bug" ? "What went wrong?" : "What would you like to see?"}
              </Label>
              <Input
                id="fb-title"
                className="mt-1.5"
                placeholder={type === "bug" ? "Short summary of the issue" : "Short title for your idea"}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="fb-description">
                {type === "bug" ? "Steps to reproduce" : "Describe the idea"}
              </Label>
              <Textarea
                id="fb-description"
                className="mt-1.5"
                rows={6}
                placeholder={
                  type === "bug"
                    ? "1. Go to...\n2. Click...\n3. See the error"
                    : "Explain what it would do and why it would be useful..."
                }
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="w-full bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
            >
              {isSubmitting ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting...</>
              ) : (
                <><Send className="mr-2 h-4 w-4" /> {type === "bug" ? "Submit Bug Report" : "Post Feature Request"}</>
              )}
            </Button>
          </div>

        </div>
      </div>
      <Footer />
    </>
  );
};

export default ArtistFeedbackPage;
