"use client";

import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  type FieldValue,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { getFirebaseFirestore } from "@/lib/firebase/client";

export interface ArcFirestoreUserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  provider: string;
  createdAt: FieldValue | string;
  lastLoginAt: FieldValue | string;
  emailVerified: boolean;
  accountStatus: "active" | "suspended";
  plan: "free" | "pro" | "team" | "enterprise";
}

/**
 * Creates or updates users/{uid} in Cloud Firestore.
 * Never stores passwords or sensitive credentials.
 */
export async function syncFirestoreUserProfile(
  user: User,
  overrides?: { displayName?: string; provider?: string }
): Promise<void> {
  const db = getFirebaseFirestore();
  if (!db) return;

  const userRef = doc(db, "users", user.uid);
  const existing = await getDoc(userRef);

  const primaryProvider =
    overrides?.provider ||
    user.providerData[0]?.providerId ||
    "password";

  if (!existing.exists()) {
    const profile: ArcFirestoreUserProfile = {
      uid: user.uid,
      displayName:
        overrides?.displayName?.trim() ||
        user.displayName ||
        user.email?.split("@")[0] ||
        "ARC Builder",
      email: (user.email ?? "").toLowerCase(),
      photoURL: user.photoURL ?? null,
      provider: primaryProvider,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      emailVerified: user.emailVerified,
      accountStatus: "active",
      plan: "free",
    };
    await setDoc(userRef, profile);
  } else {
    await updateDoc(userRef, {
      displayName:
        overrides?.displayName?.trim() ||
        user.displayName ||
        existing.data().displayName ||
        "ARC Builder",
      photoURL: user.photoURL ?? existing.data().photoURL ?? null,
      emailVerified: user.emailVerified,
      lastLoginAt: serverTimestamp(),
    });
  }
}
