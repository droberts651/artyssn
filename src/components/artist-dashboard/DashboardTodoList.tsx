import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { CheckSquare, AlertCircle, CreditCard, BookOpen, Loader2 } from "lucide-react";

type DashboardTodoListProps = {
  pendingOrders: number;
  payoutEnabled: boolean;
  isConnectingStripe: boolean;
  onConnectStripe: () => void;
  storeName: string | null;
  isBioPublished: boolean | undefined;
};

const DashboardTodoList = ({
  pendingOrders,
  payoutEnabled,
  isConnectingStripe,
  onConnectStripe,
  storeName,
  isBioPublished,
}: DashboardTodoListProps) => {
  return (
    <div className="bg-white rounded-lg shadow-sm p-6">
      <h2 className="text-[1.7rem] font-semibold text-[#4A90A4] mb-4">
        To-Do
      </h2>
      {pendingOrders === 0 ? (
        <div className="flex items-center gap-3 text-[#1A4A5C] bg-[#D8ECF2] rounded-lg p-4">
          <CheckSquare size={20} />
          <p className="text-sm font-medium">You're all caught up! Nothing needs attention right now.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {pendingOrders > 0 && (
            <div className="flex items-center justify-between p-3 bg-[#EEF5F8] rounded-lg border border-[#4A90A4]">
              <div className="flex items-center gap-3">
                <AlertCircle size={18} className="text-[#4A90A4]" />
                <div>
                  <p className="text-sm font-medium text-gray-800">
                    {pendingOrders} order{pendingOrders > 1 ? "s" : ""} need{pendingOrders === 1 ? "s" : ""} shipping
                  </p>
                  <p className="text-xs text-gray-500">Mark as shipped once sent</p>
                </div>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link to="/artist/orders">View Orders</Link>
              </Button>
            </div>
          )}
        </div>
      )}


      {/* Stripe connect nudge */}
      {!payoutEnabled && (
        <div className="flex items-center justify-between p-3 bg-amber-50 rounded-lg border border-amber-300 mt-3">
          <div className="flex items-center gap-3">
            <CreditCard size={18} className="text-amber-500 shrink-0" />
            <div>
              <p className="text-sm font-medium text-gray-800">Connect your payment account</p>
              <p className="text-xs text-gray-500">Required to receive payouts from sales</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={onConnectStripe}
            disabled={isConnectingStripe}
          >
            {isConnectingStripe ? <Loader2 size={14} className="animate-spin" /> : "Connect"}
          </Button>
        </div>
      )}

      {/* Profile completion nudge */}
      {!storeName && (
        <div className="flex items-center justify-between p-3 bg-[#D8ECF2] rounded-lg border border-[#C2E0EA] mt-3">
          <div className="flex items-center gap-3">
            <AlertCircle size={18} className="text-[#4A90A4]" />
            <div>
              <p className="text-sm font-medium text-gray-800">Complete your profile</p>
              <p className="text-xs text-gray-500">Add a store name and bio to attract buyers</p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/artist/profile">Edit Profile</Link>
          </Button>
        </div>
      )}

      {/* Bio publish nudge */}
      {!isBioPublished && (
        <div className="flex items-center justify-between p-3 bg-[#EEF5F8] rounded-lg border border-[#C2E0EA] mt-3">
          <div className="flex items-center gap-3">
            <BookOpen size={18} className="text-[#4A90A4] flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-gray-800">Your bio page isn't live yet</p>
              <p className="text-xs text-gray-500">
                Tell your story — customers sent to your bio are redirected to your shop until you publish it.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild className="flex-shrink-0">
            <Link to="/artist/profile">Write Bio</Link>
          </Button>
        </div>
      )}
    </div>
  );
};

export default DashboardTodoList;
