import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Eye } from "lucide-react";

type ChecklistStep = {
  id: string;
  label: string;
  description: string;
  complete: boolean;
  actionLabel: string;
  actionPath: string;
};

type OnboardingChecklistProps = {
  isShopPublished: boolean;
  storeName: string | null;
  avatarUrl: string | null | undefined;
  isBioPublished: boolean | undefined;
  bannerImageUrl: string | null;
  totalListings: number;
  payoutEnabled: boolean;
  isConnectingStripe: boolean;
  onConnectStripe: () => void;
  onToggleShopPublished: () => void;
  userId: string | undefined;
};

const OnboardingChecklist = ({
  isShopPublished,
  storeName,
  avatarUrl,
  isBioPublished,
  bannerImageUrl,
  totalListings,
  payoutEnabled,
  isConnectingStripe,
  onConnectStripe,
  onToggleShopPublished,
  userId,
}: OnboardingChecklistProps) => {
  const checklistSteps: ChecklistStep[] = [
    {
      id: "store_name",
      label: "Set your store name",
      description: "Choose the name customers will see on your shop",
      complete: !!storeName,
      actionLabel: "Set store name",
      actionPath: "/artist/profile?tab=profile",
    },
    {
      id: "avatar",
      label: "Add a profile photo",
      description: "Put a face to your craft",
      complete: !!avatarUrl,
      actionLabel: "Upload photo",
      actionPath: "/artist/profile?tab=profile",
    },
    {
      id: "bio",
      label: "Write and publish your bio",
      description: "Tell your story — customers connect with the maker, not just the product",
      complete: !!isBioPublished,
      actionLabel: "Write bio",
      actionPath: "/artist/profile?tab=bio",
    },
    {
      id: "banner",
      label: "Upload a banner image",
      description: "Your shop's first impression",
      complete: !!bannerImageUrl,
      actionLabel: "Upload banner",
      actionPath: "/artist/dashboard#shop-banner",
    },
    {
      id: "listing",
      label: "Add at least one listing",
      description: "A shop needs something to sell",
      complete: totalListings > 0,
      actionLabel: "Create listing",
      actionPath: "/artist/listings",
    },
    {
      id: "stripe",
      label: "Connect Stripe to receive payments",
      description: "Required to receive payouts when items sell",
      complete: payoutEnabled,
      actionLabel: "Connect Stripe",
      actionPath: "/artist/dashboard",
    },
  ];

  const completedCount = checklistSteps.filter((s) => s.complete).length;
  const allPrerequisitesDone = completedCount === checklistSteps.length;
  const progressPercent = Math.round((completedCount / checklistSteps.length) * 100);

  // Shown until shop is published and all steps complete
  if (isShopPublished && completedCount >= checklistSteps.length) return null;

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 mb-6">

      {/* Header + progress */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base font-semibold text-gray-800">
            {isShopPublished ? "Shop setup" : "Set up your shop"}
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {allPrerequisitesDone
              ? isShopPublished
                ? "Your shop is live — all steps complete"
                : "Everything's ready — publish your shop when you're set"
              : `${completedCount} of ${checklistSteps.length} steps complete`}
          </p>
        </div>
        <div className="text-right">
          <span className="text-2xl font-bold text-[#4A90A4]">{progressPercent}%</span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-2 bg-gray-100 rounded-full overflow-hidden mb-5">
        <div
          className="h-full bg-[#4A90A4] rounded-full transition-all duration-500"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Steps */}
      <div className="space-y-2 mb-5">
        {checklistSteps.map((step) => (
          <div
            key={step.id}
            className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
              step.complete ? "bg-emerald-50" : "bg-gray-50"
            }`}
          >
            <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${
              step.complete ? "bg-emerald-500" : "border-2 border-gray-300"
            }`}>
              {step.complete && (
                <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                  <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <p className={`text-sm font-medium ${step.complete ? "text-emerald-700" : "text-gray-700"}`}>
                {step.label}
              </p>
              {!step.complete && (
                <p className="text-xs text-gray-400 mt-0.5">{step.description}</p>
              )}
            </div>

            {step.id === "stripe" && !step.complete ? (
              <button
                type="button"
                onClick={onConnectStripe}
                disabled={isConnectingStripe}
                className="text-xs font-medium whitespace-nowrap flex-shrink-0 transition-colors text-[#4A90A4] hover:text-[#1A4A5C] disabled:opacity-60"
              >
                {isConnectingStripe ? "Connecting…" : `${step.actionLabel} →`}
              </button>
            ) : (
              <Link
                to={step.actionPath}
                className={`text-xs font-medium whitespace-nowrap flex-shrink-0 transition-colors ${
                  step.complete
                    ? "text-emerald-600 hover:text-emerald-800"
                    : "text-[#4A90A4] hover:text-[#1A4A5C]"
                }`}
              >
                {step.complete ? "Edit →" : `${step.actionLabel} →`}
              </Link>
            )}
          </div>
        ))}
      </div>

      {/* Publish button — only enabled when all prerequisites done */}
      {!isShopPublished && (
        <div className={`rounded-lg p-4 ${allPrerequisitesDone ? "bg-[#EEF5F8] border border-[#C2E0EA]" : "bg-gray-50 border border-gray-100"}`}>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className={`text-sm font-medium ${allPrerequisitesDone ? "text-[#1A4A5C]" : "text-gray-400"}`}>
                {allPrerequisitesDone
                  ? "You're ready to go live"
                  : `Complete all ${checklistSteps.length} steps to publish`}
              </p>
              {!allPrerequisitesDone && (
                <p className="text-xs text-gray-400 mt-0.5">
                  {checklistSteps.length - completedCount} {checklistSteps.length - completedCount === 1 ? "step" : "steps"} remaining
                </p>
              )}
            </div>
            <Button
              type="button"
              onClick={onToggleShopPublished}
              disabled={!allPrerequisitesDone}
              className={`flex-shrink-0 ${
                allPrerequisitesDone
                  ? "bg-[#2C3E4C] hover:bg-[#2C3E4C]/90 text-white"
                  : "bg-gray-100 text-gray-400 cursor-not-allowed"
              }`}
            >
              Publish Shop
            </Button>
          </div>

          {/* Always show — lets artist preview before publishing */}
          <div className="mt-2 text-center">
            <a
              href={`/artists/${userId}/shop`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-[#4A90A4] hover:underline inline-flex items-center gap-1"
            >
              <Eye size={11} />
              Preview your shop →
            </a>
          </div>
        </div>
      )}

      {/* If shop IS published, show a subtle "take offline" option */}
      {isShopPublished && (
        <div className="flex items-center justify-between pt-1">
          <p className="text-xs text-gray-400">
            Your shop is live at{" "}
            <Link to={`/artists/${userId}/shop`} className="text-[#4A90A4] hover:underline" target="_blank">
              artyssn.com/artists/{userId}/shop
            </Link>
          </p>
          <button
            type="button"
            onClick={onToggleShopPublished}
            className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
          >
            Take offline
          </button>
        </div>
      )}
    </div>
  );
};

export default OnboardingChecklist;
