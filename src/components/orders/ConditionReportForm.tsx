import { X, Loader2, ImagePlus } from "lucide-react";
import { Order, ReturnRequest } from "@/hooks/useArtistOrders";

const CONDITION_OPTIONS = [
  { value: "good",             label: "Good — item returned as expected" },
  { value: "returned_damaged", label: "Item returned damaged (different from customer's claim)" },
  { value: "not_as_described", label: "Wrong item / not what I shipped" },
];

type Props = {
  returnRequest: ReturnRequest;
  conditionChoice: string;
  setConditionChoice: (v: string) => void;
  conditionPhotoFile: File | null;
  setConditionPhotoFile: (f: File | null) => void;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
};

const ConditionReportForm = ({
  returnRequest, conditionChoice, setConditionChoice,
  conditionPhotoFile, setConditionPhotoFile,
  isSubmitting, onClose, onSubmit,
}: Props) => (
  <div className="bg-gray-50 rounded-lg p-4 space-y-3 border border-gray-200">
    <div className="flex items-center justify-between">
      <p className="text-sm font-medium text-gray-700">Record return condition</p>
      <button onClick={onClose}>
        <X size={14} className="text-gray-600 hover:text-gray-800" />
      </button>
    </div>

    <div>
      <label className="text-xs text-gray-500 block mb-1">How did the item arrive?</label>
      <select
        value={conditionChoice}
        onChange={(e) => setConditionChoice(e.target.value)}
        className="w-full text-sm border border-gray-200 rounded-md px-3 py-2 bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-[#4A90A4]"
      >
        {CONDITION_OPTIONS.map((c) => (
          <option key={c.value} value={c.value}>{c.label}</option>
        ))}
      </select>
    </div>

    <div>
      <label className="text-xs text-gray-500 block mb-1">
        Photo of returned item <span className="text-gray-600">(optional)</span>
      </label>
      <label className="flex items-center gap-2 cursor-pointer border border-dashed border-gray-300 rounded-lg px-3 py-2 hover:border-[#4A90A4] transition-colors">
        <ImagePlus size={14} className="text-gray-400" />
        <span className="text-xs text-gray-500">
          {conditionPhotoFile ? conditionPhotoFile.name : "Click to attach a photo"}
        </span>
        <input
          type="file"
          accept="image/*,.heic,.heif"
          className="hidden"
          onChange={(e) => setConditionPhotoFile(e.target.files?.[0] ?? null)}
        />
      </label>
    </div>

    {conditionChoice !== "good" && (
      <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700">
        Flagging a dispute will pause the customer's refund and notify our admin team for review. Only do this if the return is genuinely not as claimed.
      </div>
    )}

    <div className="flex gap-2 pt-1">
      <button
        onClick={onClose}
        className="flex-1 text-sm border border-gray-200 rounded-lg py-2 text-gray-600 hover:bg-gray-100 transition-colors"
      >
        Skip for now
      </button>
      <button
        onClick={onSubmit}
        disabled={isSubmitting}
        className="flex-1 text-sm bg-[#4A90A4] hover:bg-[#62A8BC] text-white rounded-lg py-2 font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
      >
        {isSubmitting ? (
          <><Loader2 size={13} className="animate-spin" /> Submitting…</>
        ) : "Submit Report"}
      </button>
    </div>
  </div>
);

export { CONDITION_OPTIONS };
export default ConditionReportForm;
