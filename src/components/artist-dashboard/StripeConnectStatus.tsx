import { Button } from "@/components/ui/button";
import { CheckCircle2, ExternalLink, Loader2 } from "lucide-react";

type StripeConnectStatusProps = {
  isOpeningStripeDashboard: boolean;
  onOpenStripeDashboard: () => void;
};

// Low-key confirmation, not a call to action — shown once Stripe is
// connected so artists have somewhere to check their account, unlike the
// "Connect your payment account" banner it replaces which just disappears.
const StripeConnectStatus = ({ isOpeningStripeDashboard, onOpenStripeDashboard }: StripeConnectStatusProps) => (
  <div className="bg-white border border-gray-100 rounded-lg p-4 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div className="flex items-center gap-2.5">
      <CheckCircle2 size={16} className="text-emerald-500 flex-shrink-0" />
      <p className="text-sm text-gray-600">Stripe account connected</p>
    </div>
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onOpenStripeDashboard}
      disabled={isOpeningStripeDashboard}
      className="text-gray-600 border-gray-200 hover:bg-gray-50 shrink-0"
    >
      {isOpeningStripeDashboard
        ? <><Loader2 size={13} className="animate-spin mr-1.5" /> Opening…</>
        : <>Manage on Stripe <ExternalLink size={13} className="ml-1.5" /></>}
    </Button>
  </div>
);

export default StripeConnectStatus;
