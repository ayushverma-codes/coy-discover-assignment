"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Heart,
  X,
  Compass,
  RefreshCw,
  ArrowLeft,
  LoaderCircle,
} from "lucide-react";

import type {
  PublicProfile,
  PublicMatch,
  SwipeAction,
} from "@/features/discovery/types";

import {
  loadDiscoverProfiles,
  loadMutualMatches,
  sendSwipeDecision,
  ApiClientError,
} from "@/features/discovery/client/discovery-api";

import { SwipeableProfile } from "./swipeable-profile";
import { MatchList } from "./match-list";
import { MatchAnnouncement } from "./match-announcement";

interface DiscoveryState {
  profiles: PublicProfile[];
  matches: PublicMatch[];
}

type DiscoveryView = "feed" | "matches";

export function DiscoveryScreen() {
  const [discoveryState, setDiscoveryState] =
    useState<DiscoveryState | null>(null);

  const [activeView, setActiveView] =
    useState<DiscoveryView>("feed");

  const [newMatch, setNewMatch] =
    useState<PublicMatch | null>(null);

  const [isSavingSwipe, setIsSavingSwipe] = useState(false);

  const [exitAction, setExitAction] =
    useState<SwipeAction | null>(null);

  const [loadError, setLoadError] =
    useState<string | null>(null);

  const [swipeError, setSwipeError] =
    useState<string | null>(null);

  const [pendingRetry, setPendingRetry] =
    useState<SwipeAction | null>(null);

  const [reloadVersion, setReloadVersion] = useState(0);

  const swipeInProgress = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDiscoveryState() {
      try {
        const [feed, matches] = await Promise.all([
          loadDiscoverProfiles(controller.signal),
          loadMutualMatches(controller.signal),
        ]);

        if (!controller.signal.aborted) {
          setDiscoveryState({
            profiles: feed.profiles,
            matches: matches.matches,
          });

          setLoadError(null);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Unable to load Discover."
          );
        }
      }
    }

    void loadDiscoveryState();

    return () => controller.abort();
  }, [reloadVersion]);

  function reloadDiscoveryState() {
    if (swipeInProgress.current) return;

    setDiscoveryState(null);
    setLoadError(null);
    setSwipeError(null);
    setPendingRetry(null);
    setReloadVersion(value => value + 1);
  }

  function showView(nextView: DiscoveryView) {
    if (swipeInProgress.current) return;

    setNewMatch(null);
    setActiveView(nextView);
    reloadDiscoveryState();
  }

  async function chooseProfile(
    action: SwipeAction
  ) {
    const profile = discoveryState?.profiles[0];

    if (
      !profile ||
      swipeInProgress.current ||
      (pendingRetry && pendingRetry !== action)
    ) {
      return;
    }

    swipeInProgress.current = true;

    setIsSavingSwipe(true);
    setSwipeError(null);

    let needsReload = false;

    try {
      const response = await sendSwipeDecision({
        profileId: profile.id,
        action,
      });

      // Animate only after the backend confirms the swipe.
      if (!window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches) {
        setExitAction(action);

        await new Promise<void>(resolve => {
          window.setTimeout(resolve, 240);
        });
      }

      setDiscoveryState(previous => {
        if (!previous) return previous;

        const matches =
          response.matched &&
          !previous.matches.some(
            match => match.id === response.match.id
          )
            ? [response.match, ...previous.matches]
            : previous.matches;

        return {
          profiles: previous.profiles.filter(
            item => item.id !== profile.id
          ),
          matches,
        };
      });

      setPendingRetry(null);

      if (response.matched) {
        setNewMatch(response.match);
      }
    } catch (error) {
      if (
        error instanceof ApiClientError &&
        (error.status === 409 || error.status === 404)
      ) {
        needsReload = true;
      } else {
        // The request may have reached the server.
        // Retrying the same action is safe.
        setPendingRetry(action);

        setSwipeError(
          "Could not confirm your swipe. Retry the same action."
        );
      }
    } finally {
      swipeInProgress.current = false;
      setExitAction(null);
      setIsSavingSwipe(false);

      if (needsReload) {
        reloadDiscoveryState();
      }
    }
  }

  if (newMatch) {
    return (
      <MatchAnnouncement
        match={newMatch}
        onContinue={() => showView("feed")}
        onViewMatches={() => showView("matches")}
      />
    );
  }

  const activeProfile = discoveryState?.profiles[0];

  return (
    <div className="discover-page">
      <header className="discover-header">
        <div>
          <span className="eyebrow">
            MEET SOMEONE NEW
          </span>

          <h1>
            {activeView === "feed"
              ? "Discover"
              : "Matches"}
            <span className="heading-dot">.</span>
          </h1>
        </div>

        <button
          className="header-button"
          disabled={isSavingSwipe}
          onClick={() =>
            showView(
              activeView === "feed" ? "matches" : "feed"
            )
          }
        >
          {activeView === "feed" ? (
            <>
              <Heart size={17} />
              Matches
              {discoveryState && (
                <span className="match-count">
                  {discoveryState.matches.length}
                </span>
              )}
            </>
          ) : (
            <>
              <ArrowLeft size={17} />
              Discover
            </>
          )}
        </button>
      </header>

      <p className="discover-subtitle">
        {activeView === "feed"
          ? "A little curiosity can go a long way."
          : "The feeling is mutual."}
      </p>

      {loadError ? (
        <section className="empty-state" role="alert">
          <div className="state-icon peach">
            <RefreshCw size={36} />
          </div>

          <h2>Couldn&apos;t load Discover</h2>
          <p>{loadError}</p>

          <button
            className="primary-button"
            onClick={reloadDiscoveryState}
          >
            Try again
          </button>
        </section>
      ) : !discoveryState ? (
        <section
          className="loading-state"
          role="status"
        >
          <LoaderCircle
            size={38}
            className="loading-spinner"
          />
          <p>Finding new connections...</p>
        </section>
      ) : activeView === "matches" ? (
        <MatchList
          matches={discoveryState.matches}
          onDiscover={() => showView("feed")}
        />
      ) : !activeProfile ? (
        <section className="empty-state">
          <div className="state-icon lavender">
            <Compass size={44} />
          </div>

          <h2>You&apos;re all caught up!</h2>

          <p>
            You&apos;ve discovered everyone available.
            Previously swiped profiles won&apos;t appear again.
          </p>

          <button
            className="primary-button"
            onClick={() => showView("matches")}
          >
            View matches
          </button>

          <button
            className="secondary-button"
            onClick={reloadDiscoveryState}
          >
            Check again
          </button>
        </section>
      ) : (
        <>
          <div className="feed-meta">
            <span>
              {discoveryState.profiles.length}{" "}
              {discoveryState.profiles.length === 1 ? "profile" : "profiles"} remaining
            </span>

            <span className="privacy-label">
              Mutual interest only
            </span>
          </div>

          <SwipeableProfile
            key={activeProfile.id}
            profile={activeProfile}
            disabled={isSavingSwipe || pendingRetry !== null}
            exitAction={exitAction}
            onSwipe={action => void chooseProfile(action)}
          />

          {swipeError && (
            <div
              className="error-message"
              role="alert"
            >
              {swipeError}

              <button
                disabled={isSavingSwipe}
                onClick={reloadDiscoveryState}
              >
                Refresh feed
              </button>
            </div>
          )}

          <div
            className="swipe-actions"
            aria-label="Profile actions"
          >
            <button
              className="swipe-control pass-control"
              aria-label={`Pass on ${activeProfile.name}`}
              disabled={
                isSavingSwipe ||
                pendingRetry === "like"
              }
              onClick={() => void chooseProfile("pass")}
            >
              <X size={30} strokeWidth={2.5} />
              <span>Pass</span>
            </button>

            <button
              className="swipe-control like-control"
              aria-label={`Like ${activeProfile.name}`}
              disabled={
                isSavingSwipe ||
                pendingRetry === "pass"
              }
              onClick={() => void chooseProfile("like")}
            >
              <Heart
                size={29}
                strokeWidth={2.3}
                fill="currentColor"
              />
              <span>Like</span>
            </button>
          </div>

          <p
            className="swipe-hint"
            role="status"
          >
            {isSavingSwipe
              ? "Saving your choice..."
              : pendingRetry
                ? `Retry ${pendingRetry} to confirm your choice.`
                : "Swipe left to pass, right to like. It's only a match when it's mutual."}
          </p>
        </>
      )}
    </div>
  );
}
