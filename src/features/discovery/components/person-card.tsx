import Image from "next/image";
import { MapPin } from "lucide-react";

import type {
  PublicProfile,
} from "@/features/discovery/types";

interface PersonCardProps {
  profile: PublicProfile;
}

export function PersonCard({
  profile,
}: PersonCardProps) {
  return (
    <article className="profile-card">
      <div className="profile-photo">
        <Image
          src={profile.photoUrl}
          alt={`Illustrated placeholder for ${profile.name}`}
          width={600}
          height={800}
          unoptimized
          draggable={false}
          priority
        />

        <span className="photo-label">
          Discover
        </span>
      </div>

      <div className="profile-details">
        <h2 className="profile-name">
          {profile.name}, {profile.age}
        </h2>

        <div className="profile-location">
          <MapPin size={15} />
          <span>
            {[profile.city, profile.college]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>

        <p className="profile-bio">
          {profile.bio}
        </p>

        <div
          className="interest-list"
          aria-label="Interests"
        >
          {profile.interests.map((interest, index) => (
            <span
              className={`interest-tag interest-${index % 3}`}
              key={interest}
            >
              {interest}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}
