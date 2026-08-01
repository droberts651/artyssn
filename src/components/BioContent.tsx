import StoryBlockRenderer from "@/components/StoryBlockRenderer";
import { StoryBlock } from "@/components/StoryBlockEditor";

type BioContentProps = {
  bioBlocks: StoryBlock[] | null;
  legacyBio: string | null;
};

// The exact bio-content rendering customers see on /artists/:id — shared by
// ArtistBioPage (real page) and the live preview in ArtistProfilePage so the
// two can't drift apart, same reasoning as StoryContent for stories.
const BioContent = ({ bioBlocks, legacyBio }: BioContentProps) => {
  if (bioBlocks && bioBlocks.length > 0) {
    return (
      <div>
        {bioBlocks.map((block, i) => (
          <StoryBlockRenderer key={i} block={block} accentColor="#2E7D7A" />
        ))}
      </div>
    );
  }

  if (legacyBio) {
    return (
      <>
        <blockquote className="border-l-4 pl-5 italic text-lg text-gray-600 leading-relaxed mb-6" style={{ borderColor: "#2E7D7A" }}>
          {legacyBio.split("\n")[0]}
        </blockquote>
        {legacyBio.split("\n").slice(1).filter(Boolean).map((para, i) => (
          <p key={i} className="text-gray-700 leading-relaxed mb-4">{para}</p>
        ))}
      </>
    );
  }

  return <p className="text-gray-600 italic">This artist hasn't added a bio yet.</p>;
};

export default BioContent;
