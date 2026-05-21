import { Loader2 } from "lucide-react";

const sizeClasses = {
  sm: "h-6 w-6",
  md: "h-10 w-10",
  lg: "h-12 w-12",
};

const LoadingSpinner = ({
  size = "md",
  fullScreen = false,
}: {
  size?: "sm" | "md" | "lg";
  fullScreen?: boolean;
}) => {
  const spinner = (
    <Loader2 className={`animate-spin text-[#4A90A4] ${sizeClasses[size]}`} />
  );

  if (fullScreen) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        {spinner}
      </div>
    );
  }

  return spinner;
};

export default LoadingSpinner;
