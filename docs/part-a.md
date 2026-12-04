# Part A · Product recommendations

## Product exploration

I completed email verification and opened the invite link in an incognito browser, where the invite code was already populated. I explored the crush and slot-management interfaces and inspected the extra-slots purchase screen without making a purchase. I also inspected the anonymous note interface without sending a note.

## Crush Lifecycle and Slot Management

The tutorial mentioned a 30-day slot cooldown. During exploration, I could not find a clear way to withdraw a crush. These observations leave open whether withdrawal exists and when the cooldown starts.

Give each entry in the user's private crush list a clear **Withdraw interest** action. Before confirmation, show whether the slot becomes available immediately or enters cooldown. In the slot summary, show available slots, slots in cooldown, and the date each one becomes available. Use private status updates and avoid notifying the other person or exposing whether they had reciprocated through the withdrawal flow.

Interest can change. An accessible withdrawal action lets users act on that change, and a clear recovery date lets them plan their next action or evaluate extra slots without guessing. The privacy of the action matters because a recipient-facing change could reveal interest the user intended to keep anonymous.

## Anonymous Interaction Privacy Controls

Reviewing the anonymous note interface surfaced a question about recipient control. Delivery, filtering, and notification behavior remain unverified.

Add a dedicated privacy section with a control for unsolicited anonymous notes, a temporary pause for new anonymous interactions, and separate notification settings for anonymous notes and matches. Show the active settings and when a timed pause ends. Define the effect on existing items in the interface. Keep delivery decisions private so senders cannot infer that a specific person muted or paused interactions.

Anonymous interactions can be welcome at one time and intrusive at another. A pause gives users a reversible way to step back. Splitting delivery from notifications lets someone keep receiving interactions quietly, or keep match alerts while turning off anonymous-note alerts. These choices give recipients control while preserving sender anonymity.
