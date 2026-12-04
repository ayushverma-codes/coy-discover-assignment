import Image from "next/image";
import { Heart, MapPin } from "lucide-react";

import type {
  PublicMatch,
} from "@/features/discovery/types";

interface MatchListProps {
  matches: PublicMatch[];
  onDiscover: () => void;
}

export function MatchList({
  matches,
  onDiscover,
}: MatchListProps) {
  if (matches.length === 0) {
    return (
      <section className="empty-state">
        <div className="state-icon lavender">
          <Heart size={42} strokeWidth={1.8} />
        </div>

        <h2>No matches yet!</h2>

        <p>
          When you and someone else like each other,
          your mutual match will appear here.
        </p>

        <button
          className="primary-button"
          onClick={onDiscover}
        >
          Keep discovering
        </button>
      </section>
    );
  }

  return (
    <section
      className="matches-list"
      aria-label="Mutual matches"
    >
      {matches.map(match => (
        <article
          className="match-card"
          key={match.id}
        >
          <Image
            src={match.profile.photoUrl}
            alt={`Illustration of ${match.profile.name}`}
            width={80}
            height={96}
            unoptimized
            className="match-avatar"
          />

          <div className="match-details">
            <h2>
              {match.profile.name}, {match.profile.age}
            </h2>

            <div className="profile-location">
              <MapPin size={13} />
              <span>
                {match.profile.city ||
                  match.profile.college}
              </span>
            </div>

            <span className="mutual-label">
              Mutual match
            </span>
          </div>

          <Heart
            size={23}
            fill="currentColor"
            className="pink-heart"
            aria-hidden="true"
          />
        </article>
      ))}
    </section>
  );
}
