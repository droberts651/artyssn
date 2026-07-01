import { useState } from "react";
import { X, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isValidTrackingNumber, trackingValidationMessage } from "@/lib/trackingUtils";

interface SelfAttestationModalProps {
  orderId: string;
  onConfirm: (orderId: string, trackingNumber: string) => Promise<void>;
  onClose: () => void;
  isUpdating: boolean;
}

const SelfAttestationModal = ({ orderId, onConfirm, onClose, isUpdating }: SelfAttestationModalProps) => {
  const [trackingNumber, setTrackingNumber] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [showError, setShowError] = useState(false);

  const trackingValid = isValidTrackingNumber(trackingNumber);
  const canSubmit = trackingValid && acknowledged && !isUpdating;

  const handleTrackingChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTrackingNumber(e.target.value);
    setShowError(false);
  };

  const handleTrackingBlur = () => {
    if (trackingNumber.trim().length > 0 && !trackingValid) {
      setShowError(true);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-5">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} className="text-amber-500 flex-shrink-0" />
            <h2 className="text-base font-semibold text-gray-800">Confirm Manual Delivery</h2>
          </div>
          <button onClick={onClose} className="text-gray-600 hover:text-gray-800">
            <X size={18} />
          </button>
        </div>

        <p className="text-sm text-gray-600">
          Use this only if you shipped this order outside Artyssn's integrated shipping and the
          customer has received their item. Delivery via platform shipping confirms automatically —
          this manual step is for exceptions only.
        </p>

        <div className="space-y-1.5">
          <Label htmlFor="tracking" className="text-sm">
            Tracking number <span className="text-red-500">*</span>
          </Label>
          <Input
            id="tracking"
            value={trackingNumber}
            onChange={handleTrackingChange}
            onBlur={handleTrackingBlur}
            placeholder="e.g. 9400111899223397444739"
            className={`font-mono text-sm ${showError ? "border-red-400 focus-visible:ring-red-400" : ""}`}
          />
          {showError ? (
            <p className="text-xs text-red-500">{trackingValidationMessage()}</p>
          ) : (
            <p className="text-xs text-gray-500">
              USPS: 20–22 digits · UPS: starts with 1Z, 18 characters · FedEx: 12, 15, or 20 digits
            </p>
          )}
        </div>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
            className="mt-0.5 flex-shrink-0"
          />
          <span className="text-xs text-gray-600 leading-relaxed">
            I confirm this order was delivered to the customer. I understand that Artyssn may
            verify this tracking number with the carrier, and that false confirmation may result
            in payout recovery and account suspension.
          </span>
        </label>

        <div className="flex gap-3 pt-1">
          <Button variant="outline" onClick={onClose} className="flex-1" disabled={isUpdating}>
            Cancel
          </Button>
          <Button
            onClick={() => onConfirm(orderId, trackingNumber.trim())}
            disabled={!canSubmit}
            className="flex-1 bg-[#4A90A4] hover:bg-[#62A8BC]"
          >
            {isUpdating ? "Saving..." : "Confirm Delivery"}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default SelfAttestationModal;
