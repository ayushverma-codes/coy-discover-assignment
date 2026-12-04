import "server-only";

import type { PublicProfile } from "@/features/discovery/types";
import { DEMO_VIEWER_ID } from "@/features/discovery/server/settings";

type ProfileSeedRow = [
  name: string,
  age: number,
  city: string,
  bio: string,
  interests: string[],
];

const profileRows: ProfileSeedRow[] = [
  ["Ananya", 23, "Bengaluru",
    "Coffee, bookstores and spontaneous weekend plans.",
    ["Reading", "Coffee", "Travel"]],

  ["Arjun", 25, "Mumbai",
    "Always looking for a good film or a better playlist.",
    ["Cinema", "Music", "Photography"]],

  ["Riya", 22, "Delhi",
    "A creative soul who enjoys exploring new cafes.",
    ["Art", "Coffee", "Fashion"]],

  ["Kabir", 26, "Pune",
    "Happiest on a mountain trail or behind a camera.",
    ["Hiking", "Photography", "Travel"]],

  ["Meera", 24, "Hyderabad",
    "Food enthusiast with a soft spot for live music.",
    ["Cooking", "Music", "Food"]],

  ["Aditya", 23, "Chennai",
    "Tech enthusiast, amateur guitarist and curious reader.",
    ["Technology", "Guitar", "Reading"]],

  ["Ishita", 21, "Kolkata",
    "Collecting stories, postcards and little memories.",
    ["Writing", "Travel", "Art"]],

  ["Vihaan", 27, "Jaipur",
    "Weekend cyclist and full-time dessert enthusiast.",
    ["Cycling", "Food", "Fitness"]],

  ["Sneha", 25, "Ahmedabad",
    "Enjoys quiet mornings, yoga and meaningful conversations.",
    ["Yoga", "Reading", "Wellness"]],

  ["Rohan", 24, "Bhubaneswar",
    "Football, coastal road trips and homemade pizza.",
    ["Football", "Travel", "Cooking"]],

  ["Aditi", 22, "Delhi",
    "Learning something new every day, preferably outdoors.",
    ["Nature", "Hiking", "Photography"]],

  ["Dev", 26, "Bengaluru",
    "A software enthusiast who spends weekends cooking.",
    ["Technology", "Cooking", "Gaming"]],

  ["Nandini", 23, "Mumbai",
    "Big fan of museums, indie music and sunsets.",
    ["Art", "Music", "Photography"]],

  ["Kunal", 25, "Lucknow",
    "Enjoys cricket, street food and long conversations.",
    ["Cricket", "Food", "Travel"]],

  ["Tara", 24, "Chandigarh",
    "Plant parent, occasional painter and mountain lover.",
    ["Gardening", "Painting", "Hiking"]],

  ["Yash", 22, "Indore",
    "Usually searching for hidden food spots or new music.",
    ["Food", "Music", "Exploring"]],

  ["Kavya", 26, "Pune",
    "Designer by day, board-game enthusiast by night.",
    ["Design", "Board Games", "Coffee"]],

  ["Siddharth", 28, "Hyderabad",
    "Curious about history, architecture and different cultures.",
    ["History", "Architecture", "Travel"]],

  ["Sana", 23, "Chennai",
    "Enjoys dancing, baking and meeting creative people.",
    ["Dancing", "Baking", "Art"]],

  ["Neil", 24, "Goa",
    "Beach walks, acoustic music and slow weekends.",
    ["Music", "Swimming", "Nature"]],

  ["Avni", 21, "Jaipur",
    "Sketching my way through life, one notebook at a time.",
    ["Sketching", "Reading", "Design"]],

  ["Dhruv", 27, "Delhi",
    "A fitness enthusiast who never says no to dessert.",
    ["Fitness", "Food", "Cycling"]],

  ["Priya", 25, "Bengaluru",
    "Loves science fiction, rainy evenings and good coffee.",
    ["Books", "Cinema", "Coffee"]],

  ["Aryan", 23, "Kolkata",
    "Exploring new places through food and photography.",
    ["Photography", "Food", "Travel"]],

  ["Diya", 22, "Mumbai",
    "A music lover with an endless list of places to visit.",
    ["Music", "Travel", "Dance"]],

  ["Reyansh", 26, "Ahmedabad",
    "Enjoys solving puzzles and trying new outdoor activities.",
    ["Puzzles", "Hiking", "Technology"]],

  ["Maya", 24, "Kochi",
    "Finding joy in ocean views, books and handmade things.",
    ["Crafts", "Reading", "Nature"]],

  ["Varun", 25, "Chandigarh",
    "Weekend road trips, badminton and interesting podcasts.",
    ["Badminton", "Travel", "Podcasts"]],

  ["Kiara", 23, "Pune",
    "Always up for a creative project or a cafe adventure.",
    ["Design", "Coffee", "Photography"]],

  ["Rahul", 27, "Bhubaneswar",
    "Enjoys running, discovering music and learning languages.",
    ["Running", "Music", "Languages"]],
];

export const DISCOVERY_PROFILES: PublicProfile[] =
  profileRows.map(([name, age, city, bio, interests], index) => {
    const id =
      `profile-${String(index + 1).padStart(3, "0")}`;

    return {
      id,
      name,
      age,
      photoUrl: `/profiles/${id}.svg`,
      bio,
      city,
      college: null,
      interests,
    };
  });

export const DEMO_VIEWER: PublicProfile = {
  id: DEMO_VIEWER_ID,
  name: "You",
  age: 24,
  photoUrl: "/profiles/demo-user.svg",
  bio: "The simulated logged-in user for Coy Discover.",
  city: "Bengaluru",
  college: null,
  interests: ["Music", "Reading", "Travel"],
};

export const DEMO_DATASET: PublicProfile[] = [
  DEMO_VIEWER,
  ...DISCOVERY_PROFILES,
];
