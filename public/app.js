// MindFlow AI — Client Application

(function () {
  "use strict";

  const DEMO_STORAGE_KEY = "mindflow_demo_sessions_v1";
  const TONE_STORAGE_KEY = "mindflow_coaching_tone";
  const COLOR_SCHEME_KEY = "color-scheme";

  let currentUser = null;
  let isDemoMode = false;
  let auth = null;

  let allInteractions = [];
  let activeSessionId = null;
  let currentMode = "assistant";
  let currentChatHistory = [];
  let currentActions = [];
  let currentAnalysis = null;
  let currentSessionTitle = "New Chat";
  let currentSessionSummary = "";
  let activeFramework = "";
  let activeActionFilter = "all";

  let isRecordingVoice = false;
  let speechRecognition = null;

  /* Core DOM elements */
  const landingHero = document.getElementById("landingHero");
  const mainDashboard = document.getElementById("mainDashboard");
  const signInBtn = document.getElementById("signInBtn");
  const heroSignInBtn = document.getElementById("heroSignInBtn");
  const tryDemoBtn = document.getElementById("tryDemoBtn");
  const demoSignInLink = document.getElementById("demoSignInLink");
  const demoModeBanner = document.getElementById("demoModeBanner");
  const signOutBtn = document.getElementById("signOutBtn");
  const authErrorMessage = document.getElementById("authErrorMessage");
  const coldStartBanner = document.getElementById("coldStartBanner");

  const userProfile = document.getElementById("userProfile");
  const userAvatar = document.getElementById("userAvatar");
  const userName = document.getElementById("userName");

  const entriesList = document.getElementById("entriesList");
  const newEntryBtn = document.getElementById("newEntryBtn");
  const messagesContainer = document.getElementById("messagesContainer");
  const messageInput = document.getElementById("messageInput");
  const sendBtn = document.getElementById("sendBtn");

  const voiceDictationBtn = document.getElementById("voiceDictationBtn");
  const voiceStatusText = document.getElementById("voiceStatusText");

  const chatModeSelect = document.getElementById("chatModeSelect");
  const reflectionContextSelect = document.getElementById("reflectionContextSelect");
  const assistantPromptsStrip = document.getElementById("assistantPromptsStrip");
  const frameworksStrip = document.getElementById("frameworksStrip");

  const synthesizeActionsBtn = document.getElementById("synthesizeActionsBtn");
  const actionsList = document.getElementById("actionsList");
  const analyzeToneBtn = document.getElementById("analyzeToneBtn");
  const clarityScoreDisplay = document.getElementById("clarityScoreDisplay");
  const sentimentLabel = document.getElementById("sentimentLabel");
  const energyLabel = document.getElementById("energyLabel");
  const thematicTags = document.getElementById("thematicTags");
  const scoreDial = document.querySelector(".score-dial");

  const exportMdBtn = document.getElementById("exportMdBtn");
  const insightsToggleBtn = document.getElementById("insightsToggleBtn");

  const activeFrameworkRow = document.getElementById("activeFrameworkRow");
  const activeFrameworkLabel = document.getElementById("activeFrameworkLabel");
  const clearFrameworkBtn = document.getElementById("clearFrameworkBtn");

  const journalGrid = document.getElementById("journalGrid");
  const openActionsBadge = document.getElementById("openActionsBadge");
  const globalActionsList = document.getElementById("globalActionsList");

  const kpiTotalReflections = document.getElementById("kpiTotalReflections");
  const kpiAvgClarity = document.getElementById("kpiAvgClarity");
  const kpiStreak = document.getElementById("kpiStreak");
  const kpiActionRate = document.getElementById("kpiActionRate");
  const clarityChartContainer = document.getElementById("clarityChartContainer");
  const moodDistributionContainer = document.getElementById("moodDistributionContainer");
  const topThemesContainer = document.getElementById("topThemesContainer");
  const generateDigestBtn = document.getElementById("generateDigestBtn");
  const weeklyDigestContent = document.getElementById("weeklyDigestContent");
  const weeklyDigestMeta = document.getElementById("weeklyDigestMeta");

  /* Dialogs & Settings */
  const settingsDialog = document.getElementById("settingsDialog");
  const openSettingsBtn = document.getElementById("openSettingsBtn");
  const coachingToneSelect = document.getElementById("coachingToneSelect");
  const exportAllJsonBtn = document.getElementById("exportAllJsonBtn");
  const deleteAllReflectionsBtn = document.getElementById("deleteAllReflectionsBtn");
  const developerConfigDetails = document.getElementById("developerConfigDetails");
  const firebaseConfigInput = document.getElementById("firebaseConfigInput");
  const saveConfigBtn = document.getElementById("saveConfigBtn");
  const systemThemeHint = document.getElementById("systemThemeHint");
  const confirmDialog = document.getElementById("confirmDialog");
  const confirmDialogTitle = document.getElementById("confirmDialogTitle");
  const confirmDialogMessage = document.getElementById("confirmDialogMessage");
  const confirmProceedBtn = document.getElementById("confirmProceedBtn");

  /* --------------------------------------------------------------------------
     Utilities
     -------------------------------------------------------------------------- */
  function showToast(message, type = "info") {
    const toast = document.getElementById("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.classList.remove("hidden");

    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.classList.add("hidden");
    }, 4000);
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function renderMarkdownSafe(text) {
    if (window.marked && typeof window.marked.parse === "function") {
      const html = window.marked.parse(text || "", { breaks: true });
      if (window.DOMPurify && typeof window.DOMPurify.sanitize === "function") {
        return window.DOMPurify.sanitize(html);
      }
    }
    return escapeHtml(text).replace(/\n/g, "<br>");
  }

  function parseTimestamp(ts) {
    if (!ts) return null;
    if (typeof ts?.toDate === "function") return ts.toDate();
    if (typeof ts?._seconds === "number") return new Date(ts._seconds * 1000);
    if (typeof ts?.seconds === "number") return new Date(ts.seconds * 1000);
    const d = new Date(ts);
    return isNaN(d.getTime()) ? null : d;
  }

  function getUserFriendlyApiError(error) {
    const message = error?.message || "";
    const lower = message.toLowerCase();
    if (message.includes("401") || lower.includes("authentication") || lower.includes("unauthorized")) {
      return "Your session may have expired. Please sign in again.";
    }
    if (message.includes("429") || lower.includes("rate limit")) {
      return "Too many requests in a short time. Please wait a moment and try again.";
    }
    if (message.includes("500") || message.includes("502") || message.includes("503")) {
      return "Server is warming up or temporarily busy. Please try again.";
    }
    if (lower.includes("fetch failed") || lower.includes("network")) {
      return "Could not reach the server. Please check your connection.";
    }
    return message || "Could not complete the request. Please try again.";
  }

  /* --------------------------------------------------------------------------
     Theme Control (System / Light / Dark)
     -------------------------------------------------------------------------- */
  const colorSchemeMedia = window.matchMedia("(prefers-color-scheme: dark)");

  function getStoredTheme() {
    try {
      const val = localStorage.getItem(COLOR_SCHEME_KEY);
      return val === "light" || val === "dark" ? val : "system";
    } catch {
      return "system";
    }
  }

  function applyThemePreference(pref) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const content = pref === "light" || pref === "dark" ? pref : "light dark";
    if (meta) {
      meta.setAttribute("content", content);
    }

    try {
      if (pref === "light" || pref === "dark") {
        localStorage.setItem(COLOR_SCHEME_KEY, pref);
      } else {
        localStorage.removeItem(COLOR_SCHEME_KEY);
      }
    } catch {}

    updateThemeButtonsUI(pref);
  }

  function updateThemeButtonsUI(pref = getStoredTheme()) {
    const systemState = colorSchemeMedia.matches ? "Dark" : "Light";
    if (systemThemeHint) {
      systemThemeHint.textContent = `(${systemState})`;
    }

    document.querySelectorAll(".theme-option").forEach((btn) => {
      const active = btn.getAttribute("data-theme") === pref;
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  colorSchemeMedia.addEventListener("change", () => updateThemeButtonsUI());

  window.addEventListener("storage", (event) => {
    if (event.key === COLOR_SCHEME_KEY) {
      const val = event.newValue === "light" || event.newValue === "dark" ? event.newValue : "system";
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute("content", val === "system" ? "light dark" : val);
      updateThemeButtonsUI(val);
    }
  });

  document.querySelectorAll(".theme-option").forEach((btn) => {
    btn.addEventListener("click", () => {
      applyThemePreference(btn.getAttribute("data-theme") || "system");
    });
  });

  function getCoachingTone() {
    try {
      return localStorage.getItem(TONE_STORAGE_KEY) || "empathetic";
    } catch {
      return "empathetic";
    }
  }

  if (coachingToneSelect) {
    coachingToneSelect.value = getCoachingTone();
    coachingToneSelect.addEventListener("change", () => {
      try {
        localStorage.setItem(TONE_STORAGE_KEY, coachingToneSelect.value);
      } catch {}
      showToast("AI style updated.", "success");
    });
  }

  /* --------------------------------------------------------------------------
     Mode Switcher (AI Assistant vs Reflection)
     -------------------------------------------------------------------------- */
  function setInsightsVisible(show) {
    if (!journalGrid) return;
    journalGrid.dataset.showInsights = show ? "true" : "false";
    insightsToggleBtn?.setAttribute("aria-pressed", show ? "true" : "false");
  }

  insightsToggleBtn?.addEventListener("click", () => {
    const currentlyShown = journalGrid?.dataset.showInsights === "true";
    setInsightsVisible(!currentlyShown);
    workspaceTabsController?.activateTab(document.getElementById("tabJournal"));
  });

  function setChatMode(mode) {
    currentMode = mode === "reflection" ? "reflection" : "assistant";
    if (chatModeSelect) chatModeSelect.value = currentMode;

    const isReflection = currentMode === "reflection";
    reflectionContextSelect?.classList.toggle("hidden", !isReflection);
    frameworksStrip?.classList.toggle("hidden", !isReflection);
    assistantPromptsStrip?.classList.toggle("hidden", isReflection);

    if (!isReflection) {
      setActiveFramework("");
      setInsightsVisible(false);
    } else if (window.innerWidth > 1200) {
      setInsightsVisible(true);
    }

    if (messageInput) {
      messageInput.placeholder = isReflection
        ? "Write your reflection..."
        : "Message MindFlow AI...";
    }
  }

  chatModeSelect?.addEventListener("change", () => {
    setChatMode(chatModeSelect.value);
  });

  /* --------------------------------------------------------------------------
     Native <dialog> Setup
     -------------------------------------------------------------------------- */
  function setupNativeDialogs() {
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };

      document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
        let pressedOutside = false;
        dialog.addEventListener("pointerdown", (e) => {
          pressedOutside = outside(e, dialog);
        });
        dialog.addEventListener("pointerup", (e) => {
          if (pressedOutside && outside(e, dialog)) {
            dialog.close("");
          }
        });
      });
    }

    [settingsDialog, confirmDialog].forEach((dialog) => {
      dialog?.addEventListener("close", () => {
        dialog.returnValue = "";
      });
    });
  }

  openSettingsBtn?.addEventListener("click", () => {
    updateThemeButtonsUI();
    if (firebaseConfigInput) {
      firebaseConfigInput.value = localStorage.getItem("custom_firebase_config") || "";
    }
    const isDebug =
      new URLSearchParams(window.location.search).get("debug") === "1" ||
      Boolean(localStorage.getItem("custom_firebase_config"));
    if (developerConfigDetails) developerConfigDetails.open = isDebug;
    settingsDialog?.showModal();
  });

  function showConfirmDialog({ title, message, confirmLabel = "Delete" }) {
    return new Promise((resolve) => {
      if (!confirmDialog) {
        resolve(window.confirm(message));
        return;
      }

      if (confirmDialogTitle) confirmDialogTitle.textContent = title;
      if (confirmDialogMessage) confirmDialogMessage.textContent = message;
      if (confirmProceedBtn) confirmProceedBtn.textContent = confirmLabel;

      const onClose = () => {
        const result = confirmDialog.returnValue === "confirm";
        confirmDialog.returnValue = "";
        confirmDialog.removeEventListener("close", onClose);
        resolve(result);
      };

      confirmDialog.addEventListener("close", onClose);
      confirmDialog.showModal();
    });
  }

  /* --------------------------------------------------------------------------
     Accessible Tabs
     -------------------------------------------------------------------------- */
  function setupTablist(tablistId, tabToPanelMap, onSelect) {
    const tablist = document.getElementById(tablistId);
    if (!tablist) return;

    const tabs = Array.from(tablist.querySelectorAll('[type="button"]'));

    function activateTab(selectedTab, focusTab = false) {
      tabs.forEach((tab) => {
        const isSelected = tab === selectedTab;
        tab.setAttribute("aria-selected", isSelected ? "true" : "false");
        tab.toggleAttribute("focusgroupstart", isSelected);

        const panelId = tabToPanelMap[tab.id];
        if (panelId) {
          const panel = document.getElementById(panelId);
          if (panel) {
            if (isSelected) panel.hidden = false;
            else panel.setAttribute("hidden", "until-found");
          }
        }
      });

      selectedTab.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        container: "nearest",
      });

      if (focusTab) selectedTab.focus();
      if (typeof onSelect === "function") onSelect(selectedTab.id);
    }

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => activateTab(tab));
    });

    tablist.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      const currentIdx = tabs.indexOf(document.activeElement);
      if (currentIdx === -1) return;

      event.preventDefault();
      let nextIdx = currentIdx;
      if (event.key === "ArrowRight") nextIdx = (currentIdx + 1) % tabs.length;
      if (event.key === "ArrowLeft") nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") nextIdx = 0;
      if (event.key === "End") nextIdx = tabs.length - 1;

      activateTab(tabs[nextIdx], true);
    });

    Object.entries(tabToPanelMap).forEach(([tabId, panelId]) => {
      const panel = document.getElementById(panelId);
      const tab = document.getElementById(tabId);
      panel?.addEventListener("beforematch", () => {
        if (tab) activateTab(tab);
      });
    });

    return { activateTab };
  }

  const workspaceTabsController = setupTablist(
    "workspaceTablist",
    {
      tabJournal: "panelJournal",
      tabActions: "panelActions",
      tabTrends: "panelTrends",
    },
    (selectedId) => {
      if (selectedId === "tabActions") renderGlobalActionTracker();
      else if (selectedId === "tabTrends") renderTrendsAndInsights();
    }
  );

  /* --------------------------------------------------------------------------
     Backend Config & Cold-Start Retry
     -------------------------------------------------------------------------- */
  async function fetchConfigWithRetry() {
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        if (attempt > 1) coldStartBanner?.classList.remove("hidden");

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        const response = await fetch("/api/config", { signal: controller.signal });
        clearTimeout(timer);

        if (response.ok) {
          coldStartBanner?.classList.add("hidden");
          return await response.json();
        }
      } catch {}

      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 2500));
      }
    }

    coldStartBanner?.classList.add("hidden");
    return null;
  }

  /* --------------------------------------------------------------------------
     Firebase Authentication
     -------------------------------------------------------------------------- */
  async function initializeFirebase() {
    try {
      let config = null;
      const serverData = await fetchConfigWithRetry();
      if (serverData?.firebaseConfig?.apiKey) config = serverData.firebaseConfig;

      if (!config?.apiKey) {
        const savedConfig = localStorage.getItem("custom_firebase_config");
        if (savedConfig) {
          try {
            const parsed = JSON.parse(savedConfig);
            if (parsed?.apiKey) config = parsed;
          } catch {}
        }
      }

      if (config?.apiKey && (config.projectId || config.authDomain) && window.firebase) {
        if (!firebase.apps.length) firebase.initializeApp(config);

        auth = firebase.auth();
        await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});

        auth.getRedirectResult().catch((err) => {
          if (err && err.code) handleFirebaseAuthError(err);
        });

        auth.onAuthStateChanged(async (user) => {
          if (user) {
            if (isDemoMode) {
              activeSessionId = null;
              currentChatHistory = [];
              currentActions = [];
              currentAnalysis = null;
            }
            isDemoMode = false;
            currentUser = user;
            try {
              await user.getIdToken();
            } catch {}
            renderAuthenticatedState(user);
            await loadCloudReflections(user.uid);
          } else if (!isDemoMode) {
            currentUser = null;
            activeSessionId = null;
            currentChatHistory = [];
            allInteractions = [];
            renderUnauthenticatedState();
          }
        });
      } else {
        auth = null;
        if (!isDemoMode) renderUnauthenticatedState();
      }
    } catch {
      auth = null;
      if (!isDemoMode) renderUnauthenticatedState();
    }
  }

  async function handleGoogleSignIn() {
    clearAuthError();

    if (!auth) {
      showAuthError(
        "Firebase Configuration Required",
        "Firebase Authentication is not configured on this server. You can use Try Demo instead."
      );
      showToast("Firebase Authentication is not configured.", "error");
      return;
    }

    const provider = new firebase.auth.GoogleAuthProvider();
    provider.addScope("profile");
    provider.addScope("email");
    provider.setCustomParameters({ prompt: "select_account" });

    try {
      if (heroSignInBtn) heroSignInBtn.disabled = true;
      if (signInBtn) signInBtn.disabled = true;

      const result = await auth.signInWithPopup(provider);
      currentUser = result.user;
      isDemoMode = false;
      clearAuthError();
      showToast(
        `Signed in as ${currentUser.displayName || currentUser.email || "User"}`,
        "success"
      );
    } catch (error) {
      if (error?.code === "auth/popup-blocked") {
        try {
          await auth.signInWithRedirect(provider);
          return;
        } catch (redirectError) {
          handleFirebaseAuthError(redirectError);
        }
      } else {
        handleFirebaseAuthError(error);
      }
    } finally {
      if (heroSignInBtn) heroSignInBtn.disabled = false;
      if (signInBtn) signInBtn.disabled = false;
    }
  }

  function handleFirebaseAuthError(error) {
    let title = "Authentication Failed";
    let detail = error?.message || "An unknown authentication error occurred.";

    if (
      error?.code === "auth/popup-closed-by-user" ||
      error?.code === "auth/cancelled-popup-request"
    ) {
      title = "Sign-In Cancelled";
      detail = "The Google Sign-In popup was closed before completion.";
    } else if (error?.code === "auth/unauthorized-domain") {
      title = "Unauthorized Domain";
      detail = `This domain (${window.location.hostname}) is not authorized in Firebase.`;
    } else if (error?.code === "auth/operation-not-allowed") {
      title = "Google Sign-In Disabled";
      detail = "Google Sign-In is not enabled in Firebase Authentication.";
    }

    showAuthError(title, detail);
    showToast(title, "error");
  }

  function showAuthError(title, detail) {
    if (!authErrorMessage) return;
    authErrorMessage.innerHTML = `<strong>${escapeHtml(title)}</strong> ${escapeHtml(detail)}`;
    authErrorMessage.classList.remove("hidden");
  }

  function clearAuthError() {
    if (!authErrorMessage) return;
    authErrorMessage.innerHTML = "";
    authErrorMessage.classList.add("hidden");
  }

  async function handleSignOut() {
    if (isDemoMode) {
      isDemoMode = false;
      allInteractions = [];
      activeSessionId = null;
      currentChatHistory = [];
      renderUnauthenticatedState();
      showToast("Exited Demo Mode.", "info");
      return;
    }

    if (auth) {
      try {
        await auth.signOut();
      } catch {}
    }

    currentUser = null;
    activeSessionId = null;
    currentChatHistory = [];
    allInteractions = [];
    renderUnauthenticatedState();
    showToast("Signed out.", "info");
  }

  /* --------------------------------------------------------------------------
     Demo Mode (Assistant + Reflection)
     -------------------------------------------------------------------------- */
  function getSeededDemoSessions() {
    const now = Date.now();
    const dayMs = 86400000;
    return [
      {
        id: "demo_session_1",
        mode: "assistant",
        title: "Structuring Weekly Deep Work",
        context: "Work & Leadership",
        lastMessage: "Here is a focused schedule for your Tuesday and Thursday mornings.",
        updatedAt: new Date(now - dayMs).toISOString(),
        createdAt: new Date(now - dayMs).toISOString(),
        history: [
          {
            role: "user",
            text: "How can I protect 2 hours of deep work every morning without missing team updates?",
          },
          {
            role: "model",
            text:
              "Here is a simple structure that keeps communication predictable while protecting focus:\n\n- **9:00–11:00 AM:** Deep work block with notifications paused.\n- **11:00–11:20 AM:** Batch check messages and unblock teammates.\n- **Calendar signal:** Mark the morning block clearly so urgent items route through a dedicated channel.",
          },
        ],
        analysis: {
          sentiment: "Constructive",
          clarityScore: 84,
          energyLevel: "Balanced",
          keyThemes: ["Boundaries", "Deep Work", "Focus"],
        },
        actions: [
          {
            id: "demo_act_1",
            title: "Block 90-minute morning focus window",
            priority: "High",
            category: "Career",
            nextStep: "Add recurring calendar holds for Tuesday and Thursday mornings.",
            completed: true,
            dueDate: null,
          },
          {
            id: "demo_act_2",
            title: "Share async response window with team",
            priority: "Medium",
            category: "Career",
            nextStep: "Post a brief note sharing your morning focus hours.",
            completed: false,
            dueDate: new Date(now + 2 * dayMs).toISOString().slice(0, 10),
          },
        ],
      },
      {
        id: "demo_session_2",
        mode: "reflection",
        title: "Unwinding After Sprint Release",
        context: "Emotional Clarity & Stress",
        framework: "Evening Wind-Down",
        lastMessage: "Writing tomorrow's first two checks helped me disconnect.",
        updatedAt: new Date(now - 2 * dayMs).toISOString(),
        createdAt: new Date(now - 2 * dayMs).toISOString(),
        history: [
          {
            role: "user",
            text: "Finished the release today, yet my mind is still racing about edge cases.",
          },
          {
            role: "model",
            text:
              "Stepping down from a busy release takes a clean boundary.\n\n- **Acknowledge completion:** You delivered the milestone.\n- **Externalize open loops:** Write tomorrow's top two checks down so you do not have to hold them in memory.\n\nWhat offline routine helps signal that your workday is finished?",
          },
        ],
        analysis: {
          sentiment: "Reflective",
          clarityScore: 76,
          energyLevel: "Calm",
          keyThemes: ["Recovery", "Closure", "Mindfulness"],
        },
        actions: [
          {
            id: "demo_act_3",
            title: "Write a 5-minute shutdown checklist",
            priority: "Medium",
            category: "Health",
            nextStep: "List tomorrow's first task before closing your laptop.",
            completed: false,
            dueDate: null,
          },
        ],
      },
    ];
  }

  function loadDemoSessions() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch {}
    const seeded = getSeededDemoSessions();
    saveDemoSessions(seeded);
    return seeded;
  }

  function saveDemoSessions(list) {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(list));
    } catch {}
  }

  function enterDemoMode() {
    isDemoMode = true;
    currentUser = null;
    allInteractions = loadDemoSessions();

    document.body.classList.remove("is-unauthenticated");
    landingHero?.classList.add("hidden");
    mainDashboard?.classList.remove("hidden");
    demoModeBanner?.classList.remove("hidden");

    signInBtn?.classList.remove("hidden");
    userProfile?.classList.add("hidden");

    renderSidebarFromMemory();
    updateGlobalBadgesAndMiniStats();

    if (allInteractions.length) {
      loadExistingSession(allInteractions[0].id, allInteractions[0]);
    } else {
      startNewSession();
    }
  }

  /* --------------------------------------------------------------------------
     Auth State UI Rendering
     -------------------------------------------------------------------------- */
  function renderAuthenticatedState(user) {
    document.body.classList.remove("is-unauthenticated");
    landingHero?.classList.add("hidden");
    mainDashboard?.classList.remove("hidden");
    demoModeBanner?.classList.add("hidden");

    signInBtn?.classList.add("hidden");
    heroSignInBtn?.classList.add("hidden");
    userProfile?.classList.remove("hidden");

    const displayName = user?.displayName || user?.email || "User";
    if (userName) userName.textContent = displayName;

    if (userAvatar) {
      userAvatar.src =
        user.photoURL || "https://lh3.googleusercontent.com/a/default-user=s96-c";
    }

    clearAuthError();
    if (!activeSessionId) startNewSession();
  }

  function renderUnauthenticatedState() {
    document.body.classList.add("is-unauthenticated");
    landingHero?.classList.remove("hidden");
    mainDashboard?.classList.add("hidden");
    demoModeBanner?.classList.add("hidden");

    signInBtn?.classList.remove("hidden");
    heroSignInBtn?.classList.remove("hidden");
    userProfile?.classList.add("hidden");

    if (userName) userName.textContent = "";
    if (userAvatar) userAvatar.src = "";
  }

  /* --------------------------------------------------------------------------
     Authenticated API Helpers
     -------------------------------------------------------------------------- */
  async function getAuthToken(forceRefresh = false) {
    if (!currentUser) throw new Error("User authentication is required.");
    const token = await currentUser.getIdToken(forceRefresh);
    if (!token) throw new Error("Authentication token unavailable.");
    return token;
  }

  async function authenticatedFetch(url, options = {}) {
    let token = await getAuthToken(false);
    const requestOptions = {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    };

    let response = await fetch(url, requestOptions);
    if (response.status === 401 && currentUser) {
      token = await getAuthToken(true);
      response = await fetch(url, {
        ...options,
        headers: {
          ...(options.headers || {}),
          Authorization: `Bearer ${token}`,
        },
      });
    }
    return response;
  }

  async function parseApiResponse(response) {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        data.message || data.error || `Server responded with status ${response.status}`
      );
    }
    return data;
  }

  /* --------------------------------------------------------------------------
     History & Persistence
     -------------------------------------------------------------------------- */
  async function loadCloudReflections(userId) {
    if (!userId || !currentUser) return;

    try {
      const response = await authenticatedFetch("/api/interactions");
      const data = await parseApiResponse(response);
      allInteractions = Array.isArray(data.interactions) ? data.interactions : [];
      if (!allInteractions.length) allInteractions = getLocalCache(userId);

      renderSidebarFromMemory();
      updateGlobalBadgesAndMiniStats();
    } catch {
      allInteractions = getLocalCache(userId);
      renderSidebarFromMemory();
      updateGlobalBadgesAndMiniStats();

      if (!allInteractions.length && entriesList) {
        entriesList.innerHTML = `<div class="entry-loading">No chats yet.</div>`;
      }
    }
  }

  function getLocalCache(userId) {
    try {
      const parsed = JSON.parse(localStorage.getItem(`mindflow_${userId}`) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLocalCache(userId, list) {
    try {
      localStorage.setItem(`mindflow_${userId}`, JSON.stringify(list));
    } catch {}
  }

  function upsertSessionInMemory(sessionObj) {
    const idx = allInteractions.findIndex((item) => item.id === sessionObj.id);
    if (idx >= 0) {
      allInteractions[idx] = { ...allInteractions[idx], ...sessionObj };
    } else {
      allInteractions.unshift(sessionObj);
    }

    allInteractions.sort((a, b) => {
      const da = parseTimestamp(a.updatedAt)?.getTime() || 0;
      const db = parseTimestamp(b.updatedAt)?.getTime() || 0;
      return db - da;
    });

    if (isDemoMode) saveDemoSessions(allInteractions);
    else if (currentUser?.uid) saveLocalCache(currentUser.uid, allInteractions);

    renderSidebarFromMemory();
    updateGlobalBadgesAndMiniStats();
  }

  function renderSidebarFromMemory() {
    if (!entriesList) return;
    const searchQuery = (document.getElementById("conversationSearchInput")?.value || "")
      .trim()
      .toLowerCase();

    entriesList.innerHTML = "";
    if (!allInteractions.length) {
      entriesList.innerHTML = `<div class="entry-loading">No saved chats yet.</div>`;
      return;
    }

    allInteractions.forEach((interaction) => {
      const item = createHistoryEntryElement(interaction.id, interaction);
      if (searchQuery) {
        const title = (interaction.title || "").toLowerCase();
        const preview = (interaction.lastMessage || "").toLowerCase();
        item.style.display =
          title.includes(searchQuery) || preview.includes(searchQuery) ? "" : "none";
      }
      entriesList.appendChild(item);
    });
  }

  function createHistoryEntryElement(docId, data) {
    const item = document.createElement("div");
    item.className = `entry-item ${docId === activeSessionId ? "active" : ""}`;
    item.id = `entry-${docId}`;

    let dateStr = "Recent";
    const parsedDate = parseTimestamp(data.updatedAt);
    if (parsedDate) {
      dateStr = parsedDate.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      });
    }

    item.innerHTML = `
      <div class="entry-item-main">
        <div class="entry-item-title">${escapeHtml(data.title || "New Chat")}</div>
        <div class="entry-item-preview">${escapeHtml(data.lastMessage || "")}</div>
        <span class="entry-item-date">${escapeHtml(dateStr)}</span>
      </div>
      <button
        class="entry-delete-btn"
        title="Delete"
        aria-label="Delete"
        type="button"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6l-1 14H6L5 6"></path>
          <path d="M10 11v6"></path>
          <path d="M14 11v6"></path>
          <path d="M9 6V4h6v2"></path>
        </svg>
      </button>
    `;

    item.addEventListener("click", () => loadExistingSession(docId, data));
    item.querySelector(".entry-delete-btn")?.addEventListener("click", (event) => {
      event.stopPropagation();
      deleteReflection(docId);
    });

    return item;
  }

  async function deleteReflection(docId) {
    if (!docId) return;

    const confirmed = await showConfirmDialog({
      title: "Delete Chat?",
      message: "This conversation and its action items will be permanently removed.",
      confirmLabel: "Delete",
    });

    if (!confirmed) return;

    if (isDemoMode) {
      allInteractions = allInteractions.filter((item) => item.id !== docId);
      saveDemoSessions(allInteractions);
      renderSidebarFromMemory();
      updateGlobalBadgesAndMiniStats();
      if (activeSessionId === docId) startNewSession();
      showToast("Deleted.", "success");
      return;
    }

    if (!currentUser) return;

    try {
      const response = await authenticatedFetch(
        `/api/interactions/${encodeURIComponent(docId)}`,
        { method: "DELETE" }
      );
      if (response.status !== 404) await parseApiResponse(response);

      allInteractions = allInteractions.filter((item) => item.id !== docId);
      saveLocalCache(currentUser.uid, allInteractions);
      renderSidebarFromMemory();
      updateGlobalBadgesAndMiniStats();

      if (activeSessionId === docId) startNewSession();
      showToast("Deleted.", "success");
    } catch (error) {
      showToast(getUserFriendlyApiError(error), "error");
    }
  }

  async function persistSession({ prompt, modelUsed, actions, analysis, title, summary }) {
    const nowIso = new Date().toISOString();
    const existing = allInteractions.find((item) => item.id === activeSessionId);

    const payload = {
      id: activeSessionId,
      sessionId: activeSessionId,
      mode: currentMode,
      title:
        title ||
        currentSessionTitle ||
        currentChatHistory[0]?.text?.substring(0, 45) ||
        "New Chat",
      lastMessage:
        prompt ||
        existing?.lastMessage ||
        currentChatHistory[currentChatHistory.length - 1]?.text ||
        "",
      context: reflectionContextSelect?.value || "General Reflection",
      framework: activeFramework || "",
      history: currentChatHistory,
      model: modelUsed || existing?.model || "",
      actions: Array.isArray(actions) ? actions : currentActions,
      analysis: analysis !== undefined ? analysis : currentAnalysis,
      summary: summary !== undefined ? summary : currentSessionSummary,
      updatedAt: nowIso,
      createdAt: existing?.createdAt || nowIso,
    };

    upsertSessionInMemory(payload);

    if (isDemoMode || !currentUser) return;

    try {
      const response = await authenticatedFetch("/api/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      await parseApiResponse(response);
    } catch {}
  }

  async function patchSessionFields(sessionId, patch) {
    const idx = allInteractions.findIndex((item) => item.id === sessionId);
    if (idx >= 0) {
      allInteractions[idx] = {
        ...allInteractions[idx],
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      if (isDemoMode) saveDemoSessions(allInteractions);
      else if (currentUser?.uid) saveLocalCache(currentUser.uid, allInteractions);
      updateGlobalBadgesAndMiniStats();
    }

    if (isDemoMode || !currentUser) return;

    try {
      const response = await authenticatedFetch(
        `/api/interactions/${encodeURIComponent(sessionId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }
      );
      if (response.status === 404) {
        const full = allInteractions.find((item) => item.id === sessionId);
        if (full) {
          await authenticatedFetch("/api/interactions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(full),
          });
        }
      }
    } catch {}
  }

  /* --------------------------------------------------------------------------
     Session Management
     -------------------------------------------------------------------------- */
  function setActiveFramework(name) {
    activeFramework = name || "";
    if (activeFrameworkRow && activeFrameworkLabel) {
      if (activeFramework) {
        activeFrameworkLabel.textContent = activeFramework;
        activeFrameworkRow.classList.remove("hidden");
      } else {
        activeFrameworkLabel.textContent = "";
        activeFrameworkRow.classList.add("hidden");
      }
    }

    document.querySelectorAll(".framework-chip").forEach((chip) => {
      chip.classList.toggle(
        "active",
        chip.getAttribute("data-framework") === activeFramework
      );
    });
  }

  clearFrameworkBtn?.addEventListener("click", () => setActiveFramework(""));

  function startNewSession() {
    activeSessionId = `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    currentChatHistory = [];
    currentActions = [];
    currentAnalysis = null;
    currentSessionTitle = "New Chat";
    currentSessionSummary = "";
    setActiveFramework("");
    setChatMode("assistant");

    if (messagesContainer) {
      const intro =
        currentMode === "assistant"
          ? "How can I help you today? Ask a question, draft text, brainstorm ideas, or switch to Reflection mode anytime."
          : "What is on your mind today? Share freely or pick a reflection template below.";

      messagesContainer.innerHTML = `
        <div class="message-bubble assistant-message">
          <div class="bubble-avatar">M</div>
          <div class="bubble-content">
            <div class="bubble-meta">
              <span class="bubble-author">MindFlow AI</span>
            </div>
            <div class="bubble-text">${escapeHtml(intro)}</div>
          </div>
        </div>
      `;
    }

    renderActionItems([]);
    renderSentimentAnalysis(null);

    if (messageInput) messageInput.value = "";
    document.querySelectorAll(".entry-item").forEach((item) => item.classList.remove("active"));
    workspaceTabsController?.activateTab(document.getElementById("tabJournal"));
    messageInput?.focus();
  }

  function loadExistingSession(docId, data) {
    if (!docId) return;

    activeSessionId = docId;
    currentChatHistory = Array.isArray(data.history) ? [...data.history] : [];
    currentActions = Array.isArray(data.actions) ? [...data.actions] : [];
    currentAnalysis = data.analysis || null;
    currentSessionTitle = data.title || "Chat";
    currentSessionSummary = data.summary || "";
    setChatMode(data.mode || (data.framework ? "reflection" : "assistant"));
    setActiveFramework(data.framework || "");

    if (data.context && reflectionContextSelect) {
      const opt = Array.from(reflectionContextSelect.options).find(
        (o) => o.value === data.context
      );
      if (opt) reflectionContextSelect.value = data.context;
    }

    if (messagesContainer) {
      messagesContainer.innerHTML = "";
      currentChatHistory.forEach((turn) => {
        appendMessageUI(
          turn.role === "user" ? "user" : "assistant",
          turn.text || ""
        );
      });
    }

    document.querySelectorAll(".entry-item").forEach((item) => item.classList.remove("active"));
    document.getElementById(`entry-${docId}`)?.classList.add("active");

    renderActionItems(currentActions);
    renderSentimentAnalysis(currentAnalysis);

    if (!currentAnalysis && currentUser && currentChatHistory.length) {
      const fullText = currentChatHistory.map((item) => item.text || "").join("\n");
      runCombinedAnalysis(fullText, { onlySentimentIfActionsExist: currentActions.length > 0 });
    }

    workspaceTabsController?.activateTab(document.getElementById("tabJournal"));
  }

  /* --------------------------------------------------------------------------
     Message UI & Streaming
     -------------------------------------------------------------------------- */
  function appendMessageUI(role, text, { streaming = false } = {}) {
    const isUser = role === "user";
    const bubble = document.createElement("div");
    bubble.className = `message-bubble ${isUser ? "user-message" : "assistant-message"}`;

    const formattedContent = isUser
      ? escapeHtml(text).replace(/\n/g, "<br>")
      : renderMarkdownSafe(text);

    bubble.innerHTML = `
      <div class="bubble-avatar">M</div>
      <div class="bubble-content">
        <div class="bubble-meta">
          <span class="bubble-author">MindFlow AI</span>
          ${
            !isUser
              ? `<button type="button" class="bubble-copy-btn" aria-label="Copy response">Copy</button>`
              : ""
          }
        </div>
        <div class="bubble-text ${streaming ? "streaming-cursor" : ""}">${formattedContent}</div>
      </div>
    `;

    const copyBtn = bubble.querySelector(".bubble-copy-btn");
    copyBtn?.addEventListener("click", async () => {
      const plain = bubble.querySelector(".bubble-text")?.innerText || "";
      try {
        await navigator.clipboard.writeText(plain);
        copyBtn.textContent = "Copied";
        setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1500);
      } catch {}
    });

    if (messagesContainer) {
      messagesContainer.appendChild(bubble);
      requestAnimationFrame(() => {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
      });
    }

    return bubble;
  }

  async function generateDemoReplyStream(userText, onDelta) {
    const trimmed = userText.trim();
    const lower = trimmed.toLowerCase();
    let reply;

    if (currentMode === "assistant") {
      if (/^(hi|hello|hey|yo|sup|good\s*(morning|afternoon|evening))\b[!.?]*$/i.test(trimmed)) {
        reply = "Hi! How can I help you today?";
      } else if (lower.includes("how are you")) {
        reply = "Doing well, thanks! What can I help you with?";
      } else if (lower.includes("summarize") || lower.includes("summary")) {
        reply =
          "Share the text you want summarized and I will condense it to the key points.";
      } else if (lower.includes("brainstorm") || lower.includes("idea")) {
        reply =
          "1. Start with one small 30-minute test.\n" +
          "2. Cut anything non-essential.\n" +
          "3. Batch similar tasks together.";
      } else if (lower.includes("draft") || lower.includes("write") || lower.includes("email") || lower.includes("message")) {
        reply =
          "Here is a short draft you can adjust:\n\n" +
          "Hi [Name], just checking in on [topic]. Let me know what works best for you.";
      } else {
        reply =
          `Got it — in Demo Mode I run locally without a live Gemini key. Sign in with a configured Gemini API key for full answers to "${trimmed.slice(0, 60)}".`;
      }
    } else {
      reply =
        "Thanks for sharing that. What feels like the single most important thing to focus on next?";
    }

    const tokens = reply.split(/(\s+)/);
    for (let i = 0; i < tokens.length; i += 3) {
      onDelta(tokens.slice(i, i + 3).join(""));
      await new Promise((r) => setTimeout(r, 18));
    }

    return { reply, model: "Demo Assistant", simulated: true };
  }

  async function streamChatFromServer(payload, onDelta) {
    let accumulated = "";
    try {
      const response = await authenticatedFetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(
          errData.message || `Server responded with status ${response.status}`
        );
      }

      if (!response.body) {
        throw new Error("Streaming body unavailable");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let finalPayload = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
        const frames = buffer.split("\n\n");
        buffer = frames.pop() || "";

        for (const frame of frames) {
          const lines = frame.split("\n");
          let eventName = "message";
          let dataLine = "";

          for (const line of lines) {
            if (line.startsWith("event:")) eventName = line.slice(6).trim();
            else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
          }

          if (!dataLine) continue;
          const parsed = JSON.parse(dataLine);

          if (eventName === "delta" && parsed.text) {
            accumulated += parsed.text;
            onDelta(accumulated);
          } else if (eventName === "done") {
            finalPayload = parsed;
          } else if (eventName === "error") {
            throw new Error(parsed.message || "Streaming error.");
          }
        }
      }

      if (!finalPayload && !accumulated) {
        throw new Error("Empty stream response");
      }

      return finalPayload || { reply: accumulated, model: "gemini-3.5-flash-lite" };
    } catch (streamError) {
      if (accumulated) throw streamError;

      const fallbackRes = await authenticatedFetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await parseApiResponse(fallbackRes);
      onDelta(data.reply);
      return data;
    }
  }

  async function sendMessage() {
    if (!messageInput) return;
    const text = messageInput.value.trim();
    if (!text) return;

    if (!currentUser && !isDemoMode) {
      showToast("Please sign in or click Try Demo first.", "error");
      return;
    }

    if (!activeSessionId) startNewSession();

    appendMessageUI("user", text);
    currentChatHistory.push({
      role: "user",
      text,
      timestamp: new Date().toISOString(),
    });

    messageInput.value = "";

    const streamingBubble = appendMessageUI("assistant", "Thinking...", {
      streaming: true,
    });
    const textEl = streamingBubble.querySelector(".bubble-text");

    messageInput.disabled = true;
    if (sendBtn) sendBtn.disabled = true;

    try {
      let result;

      if (isDemoMode) {
        let streamedText = "";
        result = await generateDemoReplyStream(text, (chunk) => {
          streamedText += chunk;
          if (textEl) textEl.innerHTML = renderMarkdownSafe(streamedText);
          if (messagesContainer) {
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
          }
        });
      } else {
        const historyForApi = currentChatHistory
          .slice(0, -1)
          .slice(-12)
          .map((turn) => ({
            role: turn.role,
            text: turn.text,
            model: turn.model || "",
          }));

        result = await streamChatFromServer(
          {
            mode: currentMode,
            message: text,
            history: historyForApi,
            context: reflectionContextSelect?.value || "General Reflection",
            framework: activeFramework,
            tone: getCoachingTone(),
            sessionSummary: currentSessionSummary,
          },
          (fullAccumulated) => {
            if (textEl) textEl.innerHTML = renderMarkdownSafe(fullAccumulated);
            if (messagesContainer) {
              messagesContainer.scrollTop = messagesContainer.scrollHeight;
            }
          }
        );
      }

      const replyText = (result?.reply || "").trim();
      if (!replyText) throw new Error("Empty response returned.");

      if (textEl) {
        textEl.classList.remove("streaming-cursor");
        textEl.innerHTML = renderMarkdownSafe(replyText);
      }

      currentChatHistory.push({
        role: "model",
        text: replyText,
        model: result.model || "",
        timestamp: new Date().toISOString(),
      });

      if (currentSessionTitle === "New Chat") {
        currentSessionTitle = text.substring(0, 48);
      }

      await persistSession({ prompt: text, modelUsed: result.model || "" });

      if (!isDemoMode && currentChatHistory.length >= 12 && currentChatHistory.length % 6 === 0) {
        refreshSessionSummary();
      }

      const userTurnsCount = currentChatHistory.filter((t) => t.role === "user").length;
      if (userTurnsCount === 1 || userTurnsCount % 2 === 1) {
        const fullText = currentChatHistory.map((item) => item.text || "").join("\n");
        await runCombinedAnalysis(fullText);
      }
    } catch (error) {
      streamingBubble.remove();
      showToast(getUserFriendlyApiError(error), "error");
      appendMessageUI(
        "assistant",
        "I couldn't complete that response. Please try again."
      );
    } finally {
      messageInput.disabled = false;
      messageInput.focus();
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  async function refreshSessionSummary() {
    try {
      const response = await authenticatedFetch("/api/chat/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ history: currentChatHistory }),
      });
      const data = await parseApiResponse(response);
      if (data.summary) currentSessionSummary = data.summary;
      if (data.title) {
        currentSessionTitle = data.title;
      }
      await patchSessionFields(activeSessionId, {
        title: currentSessionTitle,
        summary: currentSessionSummary,
      });
      renderSidebarFromMemory();
    } catch {}
  }

  /* --------------------------------------------------------------------------
     Session Analysis & Action Items
     -------------------------------------------------------------------------- */
  async function runCombinedAnalysis(fullText, { onlySentimentIfActionsExist = false } = {}) {
    if (!fullText || fullText.length < 15) return;

    if (isDemoMode) {
      currentAnalysis = {
        sentiment: "Constructive",
        clarityScore: Math.min(95, 72 + (fullText.length % 22)),
        energyLevel: "Balanced",
        keyThemes: ["Clarity", activeFramework || (currentMode === "assistant" ? "Productivity" : "Focus")],
      };
      renderSentimentAnalysis(currentAnalysis);

      if (!currentActions.length) {
        currentActions = [
          {
            id: `demo_act_${Date.now()}`,
            title: "Complete one focused 15-minute step",
            priority: "High",
            category: "Career",
            nextStep: "Pick the smallest concrete next step from this conversation.",
            completed: false,
            dueDate: null,
          },
        ];
        renderActionItems(currentActions);
      }

      await patchSessionFields(activeSessionId, {
        analysis: currentAnalysis,
        actions: currentActions,
      });
      return;
    }

    if (!currentUser) return;

    try {
      if (onlySentimentIfActionsExist) {
        const res = await authenticatedFetch("/api/analyze-sentiment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: fullText }),
        });
        const data = await parseApiResponse(res);
        currentAnalysis = {
          sentiment: data.sentiment,
          clarityScore: data.clarityScore,
          energyLevel: data.energyLevel,
          keyThemes: data.keyThemes || [],
        };
        renderSentimentAnalysis(currentAnalysis);
        await patchSessionFields(activeSessionId, { analysis: currentAnalysis });
        return;
      }

      const res = await authenticatedFetch("/api/analyze-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: fullText }),
      });
      const data = await parseApiResponse(res);

      if (data.analysis) {
        currentAnalysis = data.analysis;
        renderSentimentAnalysis(currentAnalysis);
      }

      if (Array.isArray(data.actions) && data.actions.length && !currentActions.length) {
        currentActions = data.actions;
        renderActionItems(currentActions);
      }

      if (data.title && currentChatHistory.length <= 4) {
        currentSessionTitle = data.title;
      }

      await patchSessionFields(activeSessionId, {
        title: currentSessionTitle,
        analysis: currentAnalysis,
        actions: currentActions,
      });
      renderSidebarFromMemory();
    } catch {}
  }

  function renderSentimentAnalysis(analysis) {
    if (!analysis) {
      if (clarityScoreDisplay) clarityScoreDisplay.textContent = "--";
      if (sentimentLabel) sentimentLabel.textContent = "--";
      if (energyLabel) energyLabel.textContent = "--";
      if (thematicTags) thematicTags.innerHTML = "";
      if (scoreDial) {
        scoreDial.style.background = "conic-gradient(var(--border-subtle) 0% 100%)";
      }
      return;
    }

    const score = Number(analysis.clarityScore) || 0;
    if (clarityScoreDisplay) clarityScoreDisplay.textContent = score || "--";
    if (scoreDial) {
      scoreDial.style.background = `conic-gradient(var(--text-primary) 0% ${score}%, var(--border-subtle) ${score}% 100%)`;
    }
    if (sentimentLabel) sentimentLabel.textContent = analysis.sentiment || "Reflective";
    if (energyLabel) energyLabel.textContent = analysis.energyLevel || "Balanced";

    if (thematicTags) {
      thematicTags.innerHTML = "";
      (Array.isArray(analysis.keyThemes) ? analysis.keyThemes : []).forEach((theme) => {
        if (!theme) return;
        const chip = document.createElement("span");
        chip.className = "theme-chip";
        chip.textContent = String(theme).replace(/^#+/, "").trim();
        thematicTags.appendChild(chip);
      });
    }
  }

  async function synthesizeActionItems() {
    if (!currentChatHistory.length) {
      showToast("Send a message first before synthesizing actions.", "info");
      return;
    }

    if (isDemoMode) {
      currentActions = [
        {
          id: `demo_act_${Date.now()}_1`,
          title: "Define your next 15-minute step",
          priority: "High",
          category: "Career",
          nextStep: "Write one specific deliverable and schedule 15 minutes today.",
          completed: false,
          dueDate: null,
        },
        {
          id: `demo_act_${Date.now()}_2`,
          title: "Review progress tonight",
          priority: "Medium",
          category: "Mindset",
          nextStep: "Check off completed work before ending the day.",
          completed: false,
          dueDate: null,
        },
      ];
      renderActionItems(currentActions);
      await patchSessionFields(activeSessionId, { actions: currentActions });
      showToast("Action items generated.", "success");
      return;
    }

    if (!currentUser) {
      showToast("Please sign in first.", "error");
      return;
    }

    if (synthesizeActionsBtn) {
      synthesizeActionsBtn.disabled = true;
      synthesizeActionsBtn.textContent = "Working...";
    }

    const fullContent = currentChatHistory
      .map((item) => `${item.role}: ${item.text}`)
      .join("\n\n");

    try {
      const response = await authenticatedFetch("/api/synthesize-actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: fullContent }),
      });

      const data = await parseApiResponse(response);
      currentActions = Array.isArray(data.actions) ? data.actions : [];
      renderActionItems(currentActions);
      await patchSessionFields(activeSessionId, { actions: currentActions });
      showToast("Action items updated.", "success");
    } catch (error) {
      showToast(getUserFriendlyApiError(error), "error");
    } finally {
      if (synthesizeActionsBtn) {
        synthesizeActionsBtn.disabled = false;
        synthesizeActionsBtn.textContent = "Synthesize";
      }
    }
  }

  function createActionCardElement(action, sessionId, sourceTitle = null) {
    const card = document.createElement("div");
    card.className = `action-item-card ${action.completed ? "is-completed" : ""}`;

    const priority = action?.priority || "Medium";
    const priorityClass = String(priority).toLowerCase().replace(/[^a-z0-9_-]/g, "");

    card.innerHTML = `
      <div class="action-check-row">
        <input
          type="checkbox"
          class="action-checkbox"
          aria-label="Mark ${escapeHtml(action.title)} as completed"
          ${action.completed ? "checked" : ""}
        />
        <div class="action-body">
          <div class="action-item-top">
            <span class="action-title-text">${escapeHtml(action?.title || "Action item")}</span>
            <span class="action-tag tag-${escapeHtml(priorityClass)}">${escapeHtml(priority)}</span>
          </div>
          <div class="action-step">
            ${escapeHtml(action?.nextStep || "Review plan")}
          </div>
          <div class="action-meta-footer">
            <span class="action-category-pill">${escapeHtml(action?.category || "Mindset")}</span>
            <input
              type="date"
              class="action-due-input"
              aria-label="Due date for ${escapeHtml(action.title)}"
              value="${escapeHtml(action?.dueDate || "")}"
            />
          </div>
          ${
            sourceTitle
              ? `<button type="button" class="global-action-source">${escapeHtml(sourceTitle)}</button>`
              : ""
          }
        </div>
      </div>
    `;

    card.querySelector(".action-checkbox")?.addEventListener("change", (e) => {
      toggleActionCompleted(sessionId, action.id, e.target.checked);
    });

    card.querySelector(".action-due-input")?.addEventListener("change", (e) => {
      updateActionDueDate(sessionId, action.id, e.target.value || null);
    });

    card.querySelector(".global-action-source")?.addEventListener("click", () => {
      const targetSession = allInteractions.find((s) => s.id === sessionId);
      if (targetSession) loadExistingSession(targetSession.id, targetSession);
    });

    return card;
  }

  function renderActionItems(actions) {
    if (!actionsList) return;
    actionsList.innerHTML = "";

    if (!Array.isArray(actions) || !actions.length) {
      actionsList.innerHTML = `<div class="empty-state">Click Synthesize to extract action items.</div>`;
      return;
    }

    actions.forEach((action) => {
      actionsList.appendChild(createActionCardElement(action, activeSessionId));
    });
  }

  async function toggleActionCompleted(sessionId, actionId, completed) {
    const session = allInteractions.find((s) => s.id === sessionId);
    if (!session || !Array.isArray(session.actions)) return;

    const updatedActions = session.actions.map((act) =>
      act.id === actionId ? { ...act, completed } : act
    );

    if (sessionId === activeSessionId) {
      currentActions = updatedActions;
      renderActionItems(currentActions);
    }

    await patchSessionFields(sessionId, { actions: updatedActions });
    renderGlobalActionTracker();
    showToast(completed ? "Completed." : "Reopened.", "success");
  }

  async function updateActionDueDate(sessionId, actionId, dueDate) {
    const session = allInteractions.find((s) => s.id === sessionId);
    if (!session || !Array.isArray(session.actions)) return;

    const updatedActions = session.actions.map((act) =>
      act.id === actionId ? { ...act, dueDate } : act
    );

    if (sessionId === activeSessionId) currentActions = updatedActions;
    await patchSessionFields(sessionId, { actions: updatedActions });
  }

  /* --------------------------------------------------------------------------
     Global Actions & Trends
     -------------------------------------------------------------------------- */
  function collectAllActions() {
    const list = [];
    allInteractions.forEach((session) => {
      if (Array.isArray(session.actions)) {
        session.actions.forEach((act) => {
          list.push({
            action: act,
            sessionId: session.id,
            sessionTitle: session.title || "Chat",
          });
        });
      }
    });
    return list;
  }

  function computeJournalingStreak() {
    const daySet = new Set();
    allInteractions.forEach((s) => {
      const d = parseTimestamp(s.updatedAt || s.createdAt);
      if (d) {
        daySet.add(
          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
            d.getDate()
          ).padStart(2, "0")}`
        );
      }
    });

    if (!daySet.size) return 0;

    let streak = 0;
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);

    const todayKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(cursor.getDate()).padStart(2, "0")}`;

    if (!daySet.has(todayKey)) cursor.setDate(cursor.getDate() - 1);

    while (true) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(cursor.getDate()).padStart(2, "0")}`;
      if (!daySet.has(key)) break;
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    return streak;
  }

  function updateGlobalBadgesAndMiniStats() {
    const openCount = collectAllActions().filter((item) => !item.action.completed).length;
    if (openActionsBadge) {
      openActionsBadge.textContent = String(openCount);
      openActionsBadge.classList.toggle("hidden", openCount === 0);
    }
  }

  function renderGlobalActionTracker() {
    if (!globalActionsList) return;
    globalActionsList.innerHTML = "";

    const items = collectAllActions().filter(({ action }) => {
      if (activeActionFilter === "open") return !action.completed;
      if (activeActionFilter === "completed") return Boolean(action.completed);
      if (activeActionFilter === "high") return action.priority === "High";
      return true;
    });

    if (!items.length) {
      globalActionsList.innerHTML = `<div class="empty-state">No action items match this filter.</div>`;
      return;
    }

    items.forEach(({ action, sessionId, sessionTitle: srcTitle }) => {
      globalActionsList.appendChild(createActionCardElement(action, sessionId, srcTitle));
    });
  }

  document.getElementById("actionFilterGroup")?.addEventListener("click", (event) => {
    const btn = event.target.closest(".filter-pill");
    if (!btn) return;
    activeActionFilter = btn.getAttribute("data-filter") || "all";
    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.classList.toggle("active", pill === btn);
    });
    renderGlobalActionTracker();
  });

  function renderTrendsAndInsights() {
    const total = allInteractions.length;
    const scored = allInteractions
      .map((s) => ({
        score: Number(s.analysis?.clarityScore),
        title: s.title || "Chat",
        date: parseTimestamp(s.updatedAt),
      }))
      .filter((s) => Number.isFinite(s.score) && s.score > 0);

    const avgClarity = scored.length
      ? Math.round(scored.reduce((acc, s) => acc + s.score, 0) / scored.length)
      : null;

    const allActions = collectAllActions();
    const completedCount = allActions.filter((a) => a.action.completed).length;
    const completionRate = allActions.length
      ? Math.round((completedCount / allActions.length) * 100)
      : 0;

    if (kpiTotalReflections) kpiTotalReflections.textContent = String(total);
    if (kpiAvgClarity) kpiAvgClarity.textContent = avgClarity ? `${avgClarity}/100` : "--";
    if (kpiStreak) kpiStreak.textContent = `${computeJournalingStreak()}d`;
    if (kpiActionRate) kpiActionRate.textContent = `${completionRate}%`;

    renderClarityTrendChart(scored.slice(0, 10).reverse());
    renderMoodAndThemes();
  }

  function renderClarityTrendChart(points) {
    if (!clarityChartContainer) return;

    if (!points.length) {
      clarityChartContainer.innerHTML = `<div class="empty-state">Analyze a session to see your clarity trend.</div>`;
      return;
    }

    const width = 460;
    const height = 160;
    const padX = 28;
    const padY = 20;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const coords = points.map((pt, idx) => {
      const x = points.length === 1 ? width / 2 : padX + (idx / (points.length - 1)) * innerW;
      const y = padY + ((100 - pt.score) / 100) * innerH;
      return { x, y, ...pt };
    });

    const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const circles = coords
      .map(
        (c) => `
          <g>
            <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="var(--text-primary)" />
            <text x="${c.x.toFixed(1)}" y="${(c.y - 9).toFixed(1)}" text-anchor="middle" font-size="10" fill="var(--text-secondary)">${c.score}</text>
          </g>
        `
      )
      .join("");

    clarityChartContainer.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Clarity Trend Chart">
        <line x1="${padX}" y1="${height - padY}" x2="${width - padX}" y2="${height - padY}" stroke="var(--border-subtle)" stroke-width="1" />
        <line x1="${padX}" y1="${padY}" x2="${width - padX}" y2="${padY}" stroke="var(--border-subtle)" stroke-dasharray="3 3" stroke-width="1" />
        ${coords.length > 1 ? `<polyline fill="none" stroke="var(--text-primary)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${polyline}" />` : ""}
        ${circles}
      </svg>
    `;
  }

  function renderMoodAndThemes() {
    if (!moodDistributionContainer || !topThemesContainer) return;

    const sentimentCounts = {};
    const themeCounts = {};

    allInteractions.forEach((s) => {
      const sent = s.analysis?.sentiment;
      if (sent) sentimentCounts[sent] = (sentimentCounts[sent] || 0) + 1;
      if (Array.isArray(s.analysis?.keyThemes)) {
        s.analysis.keyThemes.forEach((t) => {
          const clean = String(t).replace(/^#+/, "").trim();
          if (clean) themeCounts[clean] = (themeCounts[clean] || 0) + 1;
        });
      }
    });

    const entries = Object.entries(sentimentCounts).sort((a, b) => b[1] - a[1]);
    const maxCount = entries.length ? entries[0][1] : 1;

    if (!entries.length) {
      moodDistributionContainer.innerHTML = `<div class="empty-state">No tone data yet.</div>`;
    } else {
      moodDistributionContainer.innerHTML = entries
        .map(([label, count]) => {
          const pct = Math.round((count / maxCount) * 100);
          return `
            <div class="mood-bar-row">
              <span class="mood-bar-label">${escapeHtml(label)}</span>
              <div class="mood-bar-track"><div class="mood-bar-fill" style="width:${pct}%"></div></div>
              <span class="mood-bar-count">${count}</span>
            </div>
          `;
        })
        .join("");
    }

    const sortedThemes = Object.entries(themeCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
    topThemesContainer.innerHTML = "";
    sortedThemes.forEach(([theme, count]) => {
      const chip = document.createElement("span");
      chip.className = "theme-chip";
      chip.textContent = `${theme} (${count})`;
      topThemesContainer.appendChild(chip);
    });
  }

  async function generateWeeklyDigest() {
    if (!allInteractions.length) {
      showToast("Save at least one session first.", "info");
      return;
    }

    if (generateDigestBtn) {
      generateDigestBtn.disabled = true;
      generateDigestBtn.textContent = "Generating...";
    }

    try {
      let digestData;

      if (isDemoMode || !currentUser) {
        const total = allInteractions.length;
        const done = collectAllActions().filter((a) => a.action.completed).length;
        digestData = {
          model: "Demo Summary",
          digest: {
            headline: "Focused Execution and Clear Boundaries",
            emotionalArc: `Across ${total} sessions, clarity improved whenever tasks were broken into concrete blocks.`,
            wins: [
              `Completed ${done} tracked action item${done === 1 ? "" : "s"}`,
              "Structured complex priorities into manageable steps",
            ],
            recurringPatterns: [
              "Deep work improves when morning focus hours are protected",
              "Writing shutdown checklists reduces carry-over stress",
            ],
            focusForNextWeek:
              "Pick one high-priority open action and schedule its first 15-minute block tomorrow morning.",
            reflectionPrompt:
              "What single change would make next week noticeably calmer and more focused?",
          },
        };
      } else {
        const entriesPayload = allInteractions.slice(0, 14).map((s) => ({
          title: s.title,
          date: parseTimestamp(s.updatedAt)?.toLocaleDateString() || "Recent",
          analysis: s.analysis || null,
          lastMessage: s.lastMessage || "",
          excerpt: (s.history || []).map((t) => t.text).join(" ").slice(0, 450),
          actions: s.actions || [],
        }));

        const response = await authenticatedFetch("/api/weekly-review", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entries: entriesPayload }),
        });
        digestData = await parseApiResponse(response);
      }

      const d = digestData.digest;
      if (weeklyDigestMeta) weeklyDigestMeta.textContent = digestData.model || "";
      if (weeklyDigestContent && d) {
        weeklyDigestContent.innerHTML = `
          <h5>${escapeHtml(d.headline)}</h5>
          <p class="modal-desc">${escapeHtml(d.emotionalArc)}</p>
          <div class="digest-section">
            <strong>Wins</strong>
            <ul>${(d.wins || []).map((w) => `<li>${escapeHtml(w)}</li>`).join("")}</ul>
          </div>
          <div class="digest-section">
            <strong>Patterns</strong>
            <ul>${(d.recurringPatterns || []).map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>
          </div>
          <div class="digest-section">
            <strong>Next Focus</strong>
            <p class="modal-desc">${escapeHtml(d.focusForNextWeek)}</p>
          </div>
          <div class="digest-section">
            <strong>Question</strong>
            <p class="modal-desc"><em>${escapeHtml(d.reflectionPrompt)}</em></p>
          </div>
        `;
      }
      showToast("Weekly digest ready.", "success");
    } catch (error) {
      showToast(getUserFriendlyApiError(error), "error");
    } finally {
      if (generateDigestBtn) {
        generateDigestBtn.disabled = false;
        generateDigestBtn.textContent = "Generate Weekly Digest";
      }
    }
  }

  /* --------------------------------------------------------------------------
     Voice Input, Export & Data Management
     -------------------------------------------------------------------------- */
  function setupVoiceDictation() {
    if (!voiceDictationBtn) return;

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      voiceDictationBtn.style.display = "none";
      return;
    }

    speechRecognition = new SpeechRecognition();
    speechRecognition.continuous = true;
    speechRecognition.interimResults = true;
    speechRecognition.lang = navigator.language || "en-US";

    speechRecognition.onresult = (event) => {
      if (!messageInput) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          messageInput.value += event.results[i][0].transcript + " ";
        }
      }
    };

    speechRecognition.onerror = () => stopRecording();
    speechRecognition.onend = () => {
      if (isRecordingVoice) {
        isRecordingVoice = false;
        voiceDictationBtn.classList.remove("recording");
        if (voiceStatusText) voiceStatusText.textContent = "Voice";
      }
    };

    voiceDictationBtn.addEventListener("click", () => {
      if (isRecordingVoice) stopRecording();
      else startRecording();
    });
  }

  function startRecording() {
    if (!speechRecognition) return;
    try {
      speechRecognition.start();
      isRecordingVoice = true;
      voiceDictationBtn?.classList.add("recording");
      if (voiceStatusText) voiceStatusText.textContent = "Listening...";
    } catch {}
  }

  function stopRecording() {
    if (!speechRecognition) return;
    try {
      speechRecognition.stop();
    } catch {}
    isRecordingVoice = false;
    voiceDictationBtn?.classList.remove("recording");
    if (voiceStatusText) voiceStatusText.textContent = "Voice";
  }

  function exportMarkdown() {
    if (!currentChatHistory.length) {
      showToast("No messages to export.", "info");
      return;
    }

    let markdown = `# ${currentSessionTitle || "MindFlow AI"}\n\n`;
    markdown += `**Date:** ${new Date().toLocaleString()}\n`;
    markdown += `**Mode:** ${currentMode}\n\n---\n\n`;

    currentChatHistory.forEach((turn) => {
      const speaker = turn.role === "user" ? "### You" : "### MindFlow AI";
      markdown += `${speaker}\n\n${turn.text || ""}\n\n`;
    });

    if (currentActions.length) {
      markdown += `---\n\n### Action Items\n\n`;
      currentActions.forEach((act) => {
        markdown += `- [${act.completed ? "x" : " "}] **${act.title}** (${act.priority}) — ${act.nextStep}\n`;
      });
    }

    triggerDownload(
      markdown,
      `mindflow-${Date.now()}.md`,
      "text/markdown;charset=utf-8"
    );
    showToast("Exported Markdown.", "success");
  }

  function exportAllReflectionsJson() {
    if (!allInteractions.length) {
      showToast("No data to export.", "info");
      return;
    }
    triggerDownload(
      JSON.stringify({ exportedAt: new Date().toISOString(), sessions: allInteractions }, null, 2),
      `mindflow-backup-${Date.now()}.json`,
      "application/json;charset=utf-8"
    );
    showToast("Exported JSON.", "success");
  }

  function triggerDownload(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleDeleteAllData() {
    const confirmed = await showConfirmDialog({
      title: "Delete All Data?",
      message: "This will permanently remove every chat and action item.",
      confirmLabel: "Delete Everything",
    });
    if (!confirmed) return;

    if (isDemoMode) {
      localStorage.removeItem(DEMO_STORAGE_KEY);
      allInteractions = [];
      renderSidebarFromMemory();
      updateGlobalBadgesAndMiniStats();
      startNewSession();
      settingsDialog?.close();
      showToast("All demo data cleared.", "success");
      return;
    }

    if (!currentUser) {
      showToast("Sign in to delete cloud data.", "info");
      return;
    }

    try {
      const response = await authenticatedFetch("/api/interactions", {
        method: "DELETE",
      });
      await parseApiResponse(response);
      allInteractions = [];
      localStorage.removeItem(`mindflow_${currentUser.uid}`);
      renderSidebarFromMemory();
      updateGlobalBadgesAndMiniStats();
      startNewSession();
      settingsDialog?.close();
      showToast("All data deleted.", "success");
    } catch (error) {
      showToast(getUserFriendlyApiError(error), "error");
    }
  }

  /* --------------------------------------------------------------------------
     Event Wiring
     -------------------------------------------------------------------------- */
  signInBtn?.addEventListener("click", handleGoogleSignIn);
  heroSignInBtn?.addEventListener("click", handleGoogleSignIn);
  demoSignInLink?.addEventListener("click", handleGoogleSignIn);
  tryDemoBtn?.addEventListener("click", enterDemoMode);
  signOutBtn?.addEventListener("click", handleSignOut);
  newEntryBtn?.addEventListener("click", startNewSession);
  sendBtn?.addEventListener("click", sendMessage);
  synthesizeActionsBtn?.addEventListener("click", synthesizeActionItems);
  generateDigestBtn?.addEventListener("click", generateWeeklyDigest);
  exportMdBtn?.addEventListener("click", exportMarkdown);
  exportAllJsonBtn?.addEventListener("click", exportAllReflectionsJson);
  deleteAllReflectionsBtn?.addEventListener("click", handleDeleteAllData);

  analyzeToneBtn?.addEventListener("click", () => {
    const fullText = currentChatHistory.map((item) => item.text || "").join("\n");
    runCombinedAnalysis(fullText, { onlySentimentIfActionsExist: true });
  });

  messageInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  });

  /* Assistant prompt chips */
  document.querySelectorAll(".assistant-prompt-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (!messageInput) return;
      messageInput.value = chip.getAttribute("data-prompt") || "";
      messageInput.focus();
    });
  });

  /* Reflection framework chips */
  document.querySelectorAll(".framework-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (!messageInput) return;
      setActiveFramework(chip.getAttribute("data-framework") || "");
      messageInput.value = chip.getAttribute("data-prompt") || "";
      messageInput.focus();
    });
  });

  /* Sidebar toggle & search */
  const conversationSidebar = document.getElementById("conversationSidebar");
  const sidebarToggleBtn = document.getElementById("sidebarToggleBtn");
  const conversationSearchInput = document.getElementById("conversationSearchInput");

  sidebarToggleBtn?.addEventListener("click", () => {
    conversationSidebar?.classList.toggle("collapsed");
    const collapsed = conversationSidebar?.classList.contains("collapsed");
    sidebarToggleBtn.title = collapsed ? "Expand sidebar" : "Collapse sidebar";
    sidebarToggleBtn.setAttribute(
      "aria-label",
      collapsed ? "Expand sidebar" : "Collapse sidebar"
    );
  });

  conversationSearchInput?.addEventListener("input", () => renderSidebarFromMemory());

  saveConfigBtn?.addEventListener("click", () => {
    const firebaseConfigText = firebaseConfigInput?.value.trim() || "";
    if (!firebaseConfigText) {
      localStorage.removeItem("custom_firebase_config");
      settingsDialog?.close();
      return;
    }

    try {
      const config = JSON.parse(firebaseConfigText);
      if (!config || !config.apiKey) throw new Error("API key required.");
      localStorage.setItem("custom_firebase_config", JSON.stringify(config));
      showToast("Saved. Reloading...", "success");
      setTimeout(() => window.location.reload(), 800);
    } catch {
      showToast("Invalid JSON.", "error");
    }
  });

  /* Mobile sidebar drawer */
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const mobileSidebarClose = document.getElementById("mobileSidebarClose");
  const sidebarOverlay = document.getElementById("sidebarOverlay");

  function openMobileSidebar() {
    if (document.body.classList.contains("is-unauthenticated")) return;
    conversationSidebar?.classList.add("mobile-open");
    sidebarOverlay?.classList.add("active");
    document.body.classList.add("sidebar-open");
    mobileMenuBtn?.setAttribute("aria-expanded", "true");
  }

  function closeMobileSidebar() {
    conversationSidebar?.classList.remove("mobile-open");
    sidebarOverlay?.classList.remove("active");
    document.body.classList.remove("sidebar-open");
    mobileMenuBtn?.setAttribute("aria-expanded", "false");
  }

  mobileMenuBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    openMobileSidebar();
  });
  mobileSidebarClose?.addEventListener("click", closeMobileSidebar);
  sidebarOverlay?.addEventListener("click", closeMobileSidebar);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMobileSidebar();
  });

  conversationSidebar?.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest(".entry-item") || target.closest("#newEntryBtn")) {
      if (window.innerWidth <= 900) closeMobileSidebar();
    }
  });

  /* Boot */
  setupNativeDialogs();
  updateThemeButtonsUI();
  setupVoiceDictation();
  setChatMode("assistant");
  initializeFirebase();

  if (new URLSearchParams(window.location.search).get("demo") === "1") {
    enterDemoMode();
  }
})();
