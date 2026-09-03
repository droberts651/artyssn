import {
  Leaf, Heart, LayoutGrid, Wrench, Layers, BookOpen, MoreHorizontal,
  type LucideIcon,
} from "lucide-react";

export type StoryType = {
  value: string;
  label: string;
  description: string;
  color: string;
  icon: LucideIcon;
  accent: string;
};

export const STORY_TYPES: StoryType[] = [
  {
    value: "material",
    label: "Material source",
    description: "Where your materials come from",
    color: "bg-[#EEF5F8] text-[#1A4A5C]",
    icon: Leaf,
    accent: "#4A90A4",
  },
  {
    value: "care",
    label: "Care instructions",
    description: "How to care for the item",
    color: "bg-[#EEF5F8] text-[#1A4A5C]",
    icon: Heart,
    accent: "#4A90A4",
  },
  {
    value: "display",
    label: "Display suggestions",
    description: "How to display or use the item",
    color: "bg-[#EEF5F8] text-[#1A4A5C]",
    icon: LayoutGrid,
    accent: "#4A90A4",
  },
  {
    value: "process",
    label: "Process notes",
    description: "How the item was made",
    color: "bg-[#EEF5F8] text-[#1A4A5C]",
    icon: Wrench,
    accent: "#4A90A4",
  },
  {
    value: "collection",
    label: "Collection notes",
    description: "About a series or collection",
    color: "bg-[#EEF5F8] text-[#1A4A5C]",
    icon: Layers,
    accent: "#4A90A4",
  },
  {
    value: "source",
    label: "Source story",
    description: "The story behind the raw materials",
    color: "bg-[#EEF5F8] text-[#1A4A5C]",
    icon: BookOpen,
    accent: "#4A90A4",
  },
  {
    value: "other",
    label: "Other",
    description: "Anything else you'd like to share",
    color: "bg-[#EEF5F8] text-[#1A4A5C]",
    icon: MoreHorizontal,
    accent: "#2C3E4C",
  },
];

export const getStoryType = (value: string | null): StoryType =>
  STORY_TYPES.find((t) => t.value === value) ?? STORY_TYPES[STORY_TYPES.length - 1];
