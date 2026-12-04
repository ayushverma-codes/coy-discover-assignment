import Image from "next/image";
import { Heart, Sparkles } from "lucide-react";

import type {
  PublicMatch,
} from "@/features/discovery/types";

interface MatchAnnouncementProps {
  match: PublicMatch;
  onContinue: () => void;
  onViewMatches: () => void;
}

export function MatchAnnouncement({
  match,
  onContinue,
  onViewMatches,
}: MatchAnnouncementProps) {
  return (
    <section
      className="celebration-screen"
      aria-label="New mutual match"
      aria-live="polite"
    >
      <div className="celebration-label">
        <Sparkles size={18} />
        IT&apos;S MUTUAL!
      </div>

      <Heart
        className="celebration-heart"
        size={78}
        fill="#FF337D"
        strokeWidth={1.8}
      />

      <div className="celebration-avatars">
        <Image
          src="/profiles/demo-user.svg"
          alt="Your profile illustration"
          width={120}
          height={120}
          unoptimized
        />

        <Image
          src={match.profile.photoUrl}
          alt={`Illustration of ${match.profile.name}`}
          width={120}
          height={120}
          unoptimized
        />
      </div>

      <h1>It&apos;s a match!</h1>

      <p>
        You and {match.profile.name} liked each other.
      </p>

      <div className="celebration-actions">
        <button
          className="primary-button"
          onClick={onViewMatches}
        >
          View matches
        </button>

        <button
          className="secondary-button"
          onClick={onContinue}
        >
          Keep discovering
        </button>
      </div>
    </section>
  );
}
