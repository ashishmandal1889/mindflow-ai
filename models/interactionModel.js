// MindFlow AI — Interaction Model

import { admin, firebaseAdminActive } from "../config/firebase.js";

/* Get the Firestore database instance */
function getFirestore() {
  if (!firebaseAdminActive) {
    return null;
  }
  return admin.firestore();
}

/* Get the authenticated user's interactions collection */
function getUserInteractionsCollection(uid) {
  if (!uid || typeof uid !== "string") {
    throw new Error("Firebase user ID is required.");
  }

  const db = getFirestore();
  if (!db) {
    return null;
  }

  return db.collection("users").doc(uid).collection("interactions");
}

/* Extract allowed writable fields for an interaction */
function sanitizeInteractionFields(data) {
  const allowed = {};

  if (typeof data.title === "string") {
    allowed.title = data.title.trim().slice(0, 120) || "New Reflection";
  }

  if (typeof data.lastMessage === "string") {
    allowed.lastMessage = data.lastMessage.trim().slice(0, 2000);
  }

  if (typeof data.context === "string") {
    allowed.context = data.context.trim().slice(0, 120);
  }

  if (typeof data.framework === "string") {
    allowed.framework = data.framework.trim().slice(0, 120);
  }

  if (data.mode === "assistant" || data.mode === "reflection") {
    allowed.mode = data.mode;
  }

  if (typeof data.model === "string") {
    allowed.model = data.model.trim().slice(0, 80);
  }

  if (typeof data.summary === "string") {
    allowed.summary = data.summary.trim().slice(0, 2000);
  }

  if (Array.isArray(data.history)) {
    allowed.history = data.history
      .filter((turn) => turn && typeof turn === "object")
      .slice(-100)
      .map((turn) => ({
        role: turn.role === "user" ? "user" : "model",
        text: typeof turn.text === "string" ? turn.text.slice(0, 20000) : "",
        model: typeof turn.model === "string" ? turn.model.slice(0, 80) : "",
        timestamp:
          typeof turn.timestamp === "string"
            ? turn.timestamp
            : new Date().toISOString(),
      }));
  }

  if (Array.isArray(data.actions)) {
    allowed.actions = data.actions
      .filter((action) => action && typeof action === "object" && action.title)
      .slice(0, 20)
      .map((action) => ({
        id:
          typeof action.id === "string" && action.id.trim()
            ? action.id.trim().slice(0, 64)
            : `act_${Math.random().toString(36).slice(2, 10)}`,
        title: String(action.title).trim().slice(0, 140),
        priority: ["High", "Medium", "Low"].includes(action.priority)
          ? action.priority
          : "Medium",
        category: ["Career", "Health", "Mindset", "Personal"].includes(
          action.category
        )
          ? action.category
          : "Mindset",
        nextStep: String(action.nextStep || "").trim().slice(0, 300),
        completed: Boolean(action.completed),
        dueDate:
          typeof action.dueDate === "string" && action.dueDate.trim()
            ? action.dueDate.trim().slice(0, 20)
            : null,
      }));
  }

  if (data.analysis && typeof data.analysis === "object") {
    const clarityScore = Number(data.analysis.clarityScore);
    allowed.analysis = {
      sentiment: String(data.analysis.sentiment || "Reflective").slice(0, 40),
      clarityScore:
        Number.isFinite(clarityScore) && clarityScore >= 1 && clarityScore <= 100
          ? Math.round(clarityScore)
          : 80,
      energyLevel: String(data.analysis.energyLevel || "Balanced").slice(0, 40),
      keyThemes: Array.isArray(data.analysis.keyThemes)
        ? data.analysis.keyThemes
            .filter((t) => typeof t === "string" && t.trim())
            .map((t) => t.trim().slice(0, 40))
            .slice(0, 5)
        : [],
    };
  }

  return allowed;
}

/* Create or update a user interaction */
async function createInteraction(uid, data) {
  const collection = getUserInteractionsCollection(uid);

  if (!collection) {
    throw new Error("Firestore is not available in the current environment.");
  }

  if (!data || typeof data !== "object") {
    throw new Error("Interaction data is required.");
  }

  const interactionId =
    typeof data.id === "string" && data.id.trim()
      ? data.id.trim()
      : typeof data.sessionId === "string" && data.sessionId.trim()
      ? data.sessionId.trim()
      : null;

  if (!interactionId) {
    throw new Error("Interaction ID is required.");
  }

  if (interactionId.length > 1500) {
    throw new Error("Interaction ID is too long.");
  }

  const docRef = collection.doc(interactionId);
  const sanitized = sanitizeInteractionFields(data);

  const interactionData = {
    ...sanitized,
    uid,
    id: interactionId,
    sessionId: interactionId,
    createdAt: data.createdAt || admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };

  await docRef.set(interactionData, { merge: true });

  return {
    id: interactionId,
    ...sanitized,
  };
}

/* Partially update an existing user interaction */
async function updateInteraction(uid, interactionId, patch) {
  const collection = getUserInteractionsCollection(uid);

  if (!collection) {
    throw new Error("Firestore is not available in the current environment.");
  }

  if (!interactionId || typeof interactionId !== "string") {
    throw new Error("Interaction ID is required.");
  }

  const docRef = collection.doc(interactionId);
  const existingDoc = await docRef.get();

  if (!existingDoc.exists) {
    return null;
  }

  const sanitized = sanitizeInteractionFields(patch || {});
  if (!Object.keys(sanitized).length) {
    return { id: existingDoc.id, ...existingDoc.data() };
  }

  await docRef.set(
    {
      ...sanitized,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  const updated = await docRef.get();
  return {
    id: updated.id,
    ...updated.data(),
  };
}

/* Get all interactions belonging to the authenticated user */
async function getInteractions(uid, { summaryOnly = false } = {}) {
  const collection = getUserInteractionsCollection(uid);

  if (!collection) {
    throw new Error("Firestore is not available in the current environment.");
  }

  const snapshot = await collection.orderBy("updatedAt", "desc").get();

  return snapshot.docs.map((doc) => {
    const data = doc.data();
    if (summaryOnly) {
      const { history, ...rest } = data;
      return {
        id: doc.id,
        ...rest,
        messageCount: Array.isArray(history) ? history.length : 0,
      };
    }
    return {
      id: doc.id,
      ...data,
    };
  });
}

/* Get one interaction belonging to the authenticated user */
async function getInteraction(uid, interactionId) {
  const collection = getUserInteractionsCollection(uid);

  if (!collection) {
    throw new Error("Firestore is not available in the current environment.");
  }

  if (!interactionId || typeof interactionId !== "string") {
    throw new Error("Interaction ID is required.");
  }

  const doc = await collection.doc(interactionId).get();

  if (!doc.exists) {
    return null;
  }

  return {
    id: doc.id,
    ...doc.data(),
  };
}

/* Delete an interaction belonging to the authenticated user */
async function deleteInteraction(uid, interactionId) {
  const collection = getUserInteractionsCollection(uid);

  if (!collection) {
    throw new Error("Firestore is not available in the current environment.");
  }

  if (!interactionId || typeof interactionId !== "string") {
    throw new Error("Interaction ID is required.");
  }

  const docRef = collection.doc(interactionId);
  const existingDoc = await docRef.get();

  if (!existingDoc.exists) {
    return {
      success: false,
      id: interactionId,
      message: "Reflection not found.",
    };
  }

  await docRef.delete();

  return {
    success: true,
    id: interactionId,
  };
}

/* Delete all interactions belonging to the authenticated user */
async function deleteAllInteractions(uid) {
  const db = getFirestore();
  const collection = getUserInteractionsCollection(uid);

  if (!db || !collection) {
    throw new Error("Firestore is not available in the current environment.");
  }

  const snapshot = await collection.get();
  if (snapshot.empty) {
    return { deletedCount: 0 };
  }

  let deletedCount = 0;
  const docs = snapshot.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = db.batch();
    const chunk = docs.slice(i, i + 400);
    chunk.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    deletedCount += chunk.length;
  }

  return { deletedCount };
}

export {
  createInteraction,
  updateInteraction,
  getInteractions,
  getInteraction,
  deleteInteraction,
  deleteAllInteractions,
};
