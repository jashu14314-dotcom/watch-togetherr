
/* ==========================================
   WATCHTOGETHER COMPLETE JAVASCRIPT

   Google + Email Authentication
   Create Room / Join Room
   Firebase Chat + Members
   Movie Link Sharing
   WebRTC Camera Calls
   Browser Tab Screen Sharing
   Fullscreen Movie + Camera Overlay
========================================== */

import {
  auth,
  db,
  googleProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "./firebase.js";

import {
  updateProfile
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  ref,
  set,
  get,
  push,
  update,
  onValue,
  onChildAdded,
  remove,
  onDisconnect,
  runTransaction
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

/* ==========================================
   1. HTML ELEMENTS
========================================== */

const $ = id => document.getElementById(id);

const authContainer = $("authContainer");
const dashboard = $("dashboard");

const authForm = $("authForm");
const loginTab = $("loginTab");
const signupTab = $("signupTab");
const nameInput = $("name");
const emailInput = $("email");
const passwordInput = $("password");
const submitBtn = $("submitBtn");
const googleBtn = $("googleBtn");
const message = $("message");

const createRoomBtn = $("createRoomBtn");
const joinRoomBtn = $("joinRoomBtn");
const logoutBtn = $("logoutBtn");
const leaveRoomBtn = $("leaveRoomBtn");

const chatForm = $("chatForm");
const chatInput = $("chatInput");
const chatMessages = $("chatMessages");

const streamUrl = $("streamUrl");
const shareLinkBtn = $("shareLinkBtn");
const sharedLink = $("sharedLink");

const membersList = $("membersList");
const membersCount = $("membersCount");

const videoGrid = $("videoGrid");
const startCallBtn = $("startCallBtn");
const muteBtn = $("muteBtn");
const cameraBtn = $("cameraBtn");
const leaveCallBtn = $("leaveCallBtn");

const startShareBtn = $("startShareBtn");
const stopShareBtn = $("stopShareBtn");
const fullScreenBtn = $("fullScreenBtn");

const screenStage = $("screenStage");
const screenVideo = $("screenVideo");
const screenEmpty = $("screenEmpty");
const screenShareStatus = $("screenShareStatus");
const fullscreenCameraSlot = $("fullscreenCameraSlot");

/* ==========================================
   2. GLOBAL VARIABLES
========================================== */

let currentMode = "login";
let activeRoomCode = null;

let stopMessagesListener = null;
let stopLinkListener = null;
let stopMembersListener = null;
let stopCallParticipants = null;

let localStream = null;
let screenStream = null;
let screenSession = null;
let callActive = false;

const cameraPeers = new Map();
const screenPeers = new Map();
const pendingCameraPeers = new Set();
const pendingScreenPeers = new Set();

let videoGridPlaceholder = null;
let fullscreenExitButton = null;

/* ==========================================
   3. NOTIFICATIONS
========================================== */

function showToast(text) {
  const toast = $("toast");

  if (!toast) {
    console.log(text);
    return;
  }

  toast.textContent = text;
  toast.style.display = "block";

  clearTimeout(showToast.timer);

  showToast.timer = setTimeout(() => {
    toast.style.display = "none";
  }, 2800);
}

function showMessage(text, success = false) {
  message.textContent = text;
  message.style.color = success ? "#4ade80" : "#fca5a5";
}

/* ==========================================
   4. LOGIN AND SIGNUP
========================================== */

function setMode(mode) {
  currentMode = mode;

  const isSignup = mode === "signup";

  loginTab.classList.toggle("active", !isSignup);
  signupTab.classList.toggle("active", isSignup);

  nameInput.classList.toggle("hidden", !isSignup);
  nameInput.required = isSignup;

  submitBtn.textContent = isSignup
    ? "Create Account"
    : "Login";

  showMessage("");
}

loginTab.addEventListener("click", () => setMode("login"));
signupTab.addEventListener("click", () => setMode("signup"));

authForm.addEventListener("submit", async event => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;
  const name = nameInput.value.trim();

  if (!email || !password) {
    showMessage("Enter email and password.");
    return;
  }

  if (currentMode === "signup" && !name) {
    showMessage("Please enter your name.");
    return;
  }

  if (password.length < 6) {
    showMessage("Password must be at least 6 characters.");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Please wait...";

  try {
    if (currentMode === "signup") {
      const result = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );

      await updateProfile(result.user, {
        displayName: name
      });

      showMessage("Account created successfully!", true);

    } else {
      await signInWithEmailAndPassword(
        auth,
        email,
        password
      );

      showMessage("Login successful!", true);
    }

  } catch (error) {
    console.error(error);

    const errors = {
      "auth/email-already-in-use": "This email already has an account.",
      "auth/invalid-email": "Enter a valid email.",
      "auth/weak-password": "Use at least 6 characters.",
      "auth/user-not-found": "Account not found. Please sign up.",
      "auth/invalid-credential": "Incorrect email or password.",
      "auth/wrong-password": "Incorrect password.",
      "auth/too-many-requests": "Too many attempts. Try later.",
      "auth/network-request-failed": "Check your internet connection.",
      "auth/operation-not-allowed": "Enable this login method in Firebase."
    };

    showMessage(errors[error.code] || error.message);

  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent =
      currentMode === "signup" ? "Create Account" : "Login";
  }
});

/* ==========================================
   5. GOOGLE LOGIN
========================================== */

googleBtn.addEventListener("click", async () => {
  googleBtn.disabled = true;
  googleBtn.textContent = "Connecting...";

  try {
    await signInWithPopup(auth, googleProvider);

  } catch (error) {
    console.error(error);

    showMessage(
      error.code === "auth/unauthorized-domain"
        ? "Add localhost in Firebase Authorized Domains."
        : error.message
    );

  } finally {
    googleBtn.disabled = false;
    googleBtn.textContent = "Continue with Google";
  }
});

/* ==========================================
   6. AUTHENTICATION STATE
========================================== */

onAuthStateChanged(auth, user => {
  if (user) {
    authContainer.classList.add("hidden");
    dashboard.classList.remove("hidden");

    const displayName =
      user.displayName ||
      user.email?.split("@")[0] ||
      "Friend";

    $("userName").textContent = displayName;
    $("dashboardUser").textContent = user.email || displayName;

  } else {
    authContainer.classList.remove("hidden");
    dashboard.classList.add("hidden");
  }
});

/* ==========================================
   7. ROOM CODE GENERATOR
========================================== */

function generateRoomCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

/* ==========================================
   8. CREATE ROOM
========================================== */

createRoomBtn.addEventListener("click", async () => {
  const user = auth.currentUser;

  if (!user) {
    showToast("Please login first.");
    return;
  }

  const roomName =
    $("roomName").value.trim() || "Movie Night";

  createRoomBtn.disabled = true;

  try {
    let code = generateRoomCode();

    while (
      (await get(ref(db, `rooms/${code}/info`))).exists()
    ) {
      code = generateRoomCode();
    }

    await set(ref(db, `rooms/${code}/info`), {
      name: roomName,
      owner: user.uid,
      createdAt: Date.now()
    });

    await enterRoom(code, roomName);

  } catch (error) {
    console.error(error);
    showToast("Room creation failed: " + error.message);

  } finally {
    createRoomBtn.disabled = false;
  }
});

/* ==========================================
   9. JOIN ROOM
========================================== */

joinRoomBtn.addEventListener("click", async () => {
  const code = $("joinCode").value.trim().toUpperCase();

  if (code.length !== 6) {
    showToast("Enter a valid 6-character code.");
    return;
  }

  joinRoomBtn.disabled = true;

  try {
    const snapshot = await get(ref(db, `rooms/${code}/info`));

    if (!snapshot.exists()) {
      showToast("Room not found. Check the code.");
      return;
    }

    await enterRoom(
      code,
      snapshot.val().name || "Watch Room"
    );

  } catch (error) {
    console.error(error);
    showToast("Could not join room: " + error.message);

  } finally {
    joinRoomBtn.disabled = false;
  }
});

/* ==========================================
   10. ENTER ROOM
========================================== */

async function enterRoom(code, roomName) {
  const user = auth.currentUser;
  if (!user) return;

  if (activeRoomCode) {
    await leaveRoom(false);
  }

  activeRoomCode = code;

  const memberRef = ref(
    db,
    `rooms/${code}/members/${user.uid}`
  );

  await onDisconnect(memberRef).remove();

  await set(memberRef, {
    name: user.displayName || user.email || "Guest",
    email: user.email || "",
    joinedAt: Date.now(),
    online: true
  });

  $("homeView").classList.add("hidden");
  $("roomView").classList.remove("hidden");

  $("roomTitle").textContent = roomName;
  $("roomCode").textContent = code;

  $("sidebarRoomName").textContent = roomName;
  $("sidebarRoomCode").textContent = "Code: " + code;

  listenToMessages();
  listenToSharedLink();
  listenToMembers();

  showToast("Welcome to " + roomName);
}

/* ==========================================
   11. ROOM CHAT
========================================== */

function listenToMessages() {
  if (stopMessagesListener) {
    stopMessagesListener();
  }

  stopMessagesListener = onValue(
    ref(db, `rooms/${activeRoomCode}/messages`),
    snapshot => {
      chatMessages.innerHTML = "";

      const messages = Object.values(snapshot.val() || {});

      messages.sort(
        (a, b) => (a.createdAt || 0) - (b.createdAt || 0)
      );

      messages.forEach(item => {
        const box = document.createElement("div");
        box.className = "message";

        const sender = document.createElement("b");
        sender.textContent = item.name || "Guest";

        const time = document.createElement("small");
        time.textContent = item.createdAt
          ? " · " + new Date(item.createdAt).toLocaleTimeString(
              [], { hour: "2-digit", minute: "2-digit" }
            )
          : "";

        const text = document.createElement("p");
        text.textContent = item.text || "";

        box.append(sender, time, text);
        chatMessages.appendChild(box);
      });

      chatMessages.scrollTop = chatMessages.scrollHeight;
    }
  );
}

chatForm.addEventListener("submit", async event => {
  event.preventDefault();

  const user = auth.currentUser;
  const text = chatInput.value.trim();

  if (!user || !activeRoomCode || !text) return;

  try {
    await push(
      ref(db, `rooms/${activeRoomCode}/messages`),
      {
        uid: user.uid,
        name: user.displayName || user.email || "Guest",
        text,
        createdAt: Date.now()
      }
    );

    chatInput.value = "";

  } catch (error) {
    console.error(error);
    showToast("Message could not be sent.");
  }
});

/* ==========================================
   12. STREAMING LINK SHARING
========================================== */

shareLinkBtn.addEventListener("click", async () => {
  const user = auth.currentUser;
  const url = streamUrl.value.trim();

  if (!activeRoomCode || !user) {
    showToast("Join a room first.");
    return;
  }

  try {
    const parsed = new URL(url);

    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error("Invalid URL");
    }

    await set(
      ref(db, `rooms/${activeRoomCode}/sharedLink`),
      {
        url: parsed.href,
        by: user.displayName || user.email || "A member",
        createdAt: Date.now()
      }
    );

    streamUrl.value = "";
    showToast("Movie link shared!");

  } catch {
    showToast("Enter a valid HTTPS or HTTP link.");
  }
});

function listenToSharedLink() {
  if (stopLinkListener) {
    stopLinkListener();
  }

  stopLinkListener = onValue(
    ref(db, `rooms/${activeRoomCode}/sharedLink`),
    snapshot => {
      const data = snapshot.val();

      sharedLink.innerHTML = "";

      if (!data?.url) {
        sharedLink.textContent = "No movie link shared yet";
        return;
      }

      const label = document.createElement("span");
      label.textContent =
        (data.by || "A member") + " shared: ";

      const link = document.createElement("a");
      link.href = data.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Open movie in new tab";

      sharedLink.append(label, link);
    }
  );
}

/* ==========================================
   13. ROOM MEMBERS
========================================== */

function listenToMembers() {
  if (stopMembersListener) {
    stopMembersListener();
  }

  stopMembersListener = onValue(
    ref(db, `rooms/${activeRoomCode}/members`),
    snapshot => {
      membersList.innerHTML = "";

      const members = Object.entries(snapshot.val() || {})
        .filter(([, member]) => member.online !== false);

      membersCount.textContent = members.length;

      if (!members.length) {
        membersList.innerHTML =
          '<p class="member-empty">No members yet</p>';
        return;
      }

      members.forEach(([uid, member]) => {
        const item = document.createElement("div");
        item.className = "member-item";

        const avatar = document.createElement("div");
        avatar.className = "member-avatar";
        avatar.textContent =
          (member.name || "G").charAt(0).toUpperCase();

        const details = document.createElement("div");
        details.className = "member-details";

        const name = document.createElement("b");
        name.textContent =
          uid === auth.currentUser?.uid
            ? (member.name || "Guest") + " (You)"
            : member.name || "Guest";

        const status = document.createElement("span");
        status.textContent = "Online";

        const dot = document.createElement("span");
        dot.className = "member-dot";

        details.append(name, status);
        item.append(avatar, details, dot);
        membersList.appendChild(item);
      });
    }
  );
}

/* ==========================================
   14. WEBRTC CONFIGURATION
========================================== */

const rtcConfig = {
  iceServers: [
    {
      urls: "stun:stun.l.google.com:19302"
    }
  ]
};

function makeSessionKey(uidA, infoA, uidB, infoB) {
  const list = [
    { uid: uidA, session: infoA.session },
    { uid: uidB, session: infoB.session }
  ].sort((a, b) => a.uid.localeCompare(b.uid));

  return `${list[0].uid}_${list[0].session}__${list[1].uid}_${list[1].session}`;
}

function makeScreenPath(session, uidA, uidB) {
  const users = [uidA, uidB].sort();

  return `rooms/${activeRoomCode}/screenRtc/${session}_${users[0]}_${users[1]}`;
}

/* ==========================================
   15. DISPLAY CAMERA TILES
========================================== */

function addVideoTile(uid, name, stream, muted = false) {
  let tile = document.getElementById(`videoTile_${uid}`);

  if (!tile) {
    tile = document.createElement("div");
    tile.className = "video-tile";
    tile.id = `videoTile_${uid}`;

    const video = document.createElement("video");
    video.autoplay = true;
    video.playsInline = true;
    video.muted = muted;

    const label = document.createElement("div");
    label.className = "video-label";
    label.textContent = name;

    tile.append(video, label);

    videoGrid.querySelector(".video-placeholder")?.remove();
    videoGrid.appendChild(tile);
  }

  const video = tile.querySelector("video");

  if (video.srcObject !== stream) {
    video.srcObject = stream;
  }

  video.play().catch(() => {});
}

/* ==========================================
   16. START CAMERA CALL
========================================== */

async function startVideoCall() {
  const user = auth.currentUser;

  if (!activeRoomCode || !user) {
    showToast("Join a room before joining the call.");
    return;
  }

  if (callActive) return;

  startCallBtn.disabled = true;

  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true
    });

    callActive = true;

    addVideoTile(user.uid, "You", localStream, true);

    const session =
      Date.now() + "_" + Math.random().toString(36).slice(2, 9);

    const participantRef = ref(
      db,
      `rooms/${activeRoomCode}/callParticipants/${user.uid}`
    );

    await onDisconnect(participantRef).remove();

    await set(participantRef, {
      name: user.displayName || user.email || "Guest",
      session,
      joinedAt: Date.now()
    });

    startCallBtn.textContent = "Joined call";

    muteBtn.disabled = false;
    cameraBtn.disabled = false;
    leaveCallBtn.disabled = false;

    startShareBtn.disabled = false;

    watchCallParticipants();

    showToast("Video call joined!");

  } catch (error) {
    console.error(error);

    localStream?.getTracks().forEach(track => track.stop());
    localStream = null;
    callActive = false;

    startCallBtn.disabled = false;

    showToast("Camera/microphone error: " + error.message);
  }
}

/* ==========================================
   17. WATCH CALL PARTICIPANTS
========================================== */

function watchCallParticipants() {
  if (stopCallParticipants) {
    stopCallParticipants();
  }

  stopCallParticipants = onValue(
    ref(db, `rooms/${activeRoomCode}/callParticipants`),
    snapshot => {
      if (!callActive) return;

      const participants = snapshot.val() || {};
      const user = auth.currentUser;

      if (!user || !participants[user.uid]) return;

      const ownInfo = participants[user.uid];

      const participantIds = Object.keys(participants);

      $("callMemberCount").textContent =
        `${participantIds.length} in call`;

      Object.entries(participants).forEach(([uid, info]) => {
        if (uid === user.uid) return;

        connectCameraPeer(uid, participants)
          .catch(console.error);

        if (screenStream && ownInfo.screenSession) {
          connectScreenSender(uid, ownInfo.screenSession)
            .catch(console.error);
        }

        if (info.screenSession) {
          connectScreenReceiver(uid, info)
            .catch(console.error);
        }
      });

      for (const [uid, data] of [...cameraPeers.entries()]) {
        if (!participants[uid]) {
          closeCameraPeer(uid, data);
        }
      }

      for (const [uid, data] of [...screenPeers.entries()]) {
        const expectedSession = data.role === "sender"
          ? ownInfo.screenSession
          : participants[uid]?.screenSession;

        if (!participants[uid] || expectedSession !== data.session) {
          closeScreenPeer(uid, data);

          if (data.role === "receiver") {
            clearScreenDisplay();
          }
        }
      }
    }
  );
}

/* ==========================================
   18. CONNECT CAMERA PEER
========================================== */

async function connectCameraPeer(peerUid, participants) {
  if (!callActive || !localStream) return;

  const user = auth.currentUser;
  if (!user) return;

  const myInfo = participants[user.uid];
  const peerInfo = participants[peerUid];

  if (!myInfo || !peerInfo) return;

  const sessionKey = makeSessionKey(
    user.uid, myInfo, peerUid, peerInfo
  );

  const existing = cameraPeers.get(peerUid);

  if (existing?.sessionKey === sessionKey) return;

  if (existing) {
    closeCameraPeer(peerUid, existing);
  }

  if (pendingCameraPeers.has(peerUid)) return;

  pendingCameraPeers.add(peerUid);

  try {
    const roomCode = activeRoomCode;

    const signalPath =
      `rooms/${roomCode}/rtc/${sessionKey}`;

    const pc = new RTCPeerConnection(rtcConfig);

    const data = {
      pc,
      sessionKey,
      stops: [],
      pending: []
    };

    cameraPeers.set(peerUid, data);

    localStream.getTracks().forEach(track => {
      pc.addTrack(track, localStream);
    });

    pc.ontrack = event => {
      if (
        event.streams?.[0] &&
        cameraPeers.get(peerUid) === data
      ) {
        addVideoTile(
          peerUid,
          peerInfo.name || "Guest",
          event.streams[0]
        );
      }
    };

    pc.onicecandidate = event => {
      if (event.candidate) {
        push(
          ref(db, `${signalPath}/candidates/${user.uid}`),
          event.candidate.toJSON()
        ).catch(console.error);
      }
    };

    const stopCandidates = onChildAdded(
      ref(db, `${signalPath}/candidates/${peerUid}`),
      async snap => {
        if (cameraPeers.get(peerUid) !== data) return;

        const value = snap.val();
        if (!value) return;

        const candidate = new RTCIceCandidate(value);

        if (pc.remoteDescription) {
          try {
            await pc.addIceCandidate(candidate);
          } catch (error) {
            console.warn(error);
          }
        } else {
          data.pending.push(candidate);
        }
      }
    );

    data.stops.push(stopCandidates);

    async function flushCandidates() {
      for (const candidate of data.pending) {
        try {
          await pc.addIceCandidate(candidate);
        } catch (error) {
          console.warn(error);
        }
      }

      data.pending = [];
    }

    const isOfferer = user.uid.localeCompare(peerUid) < 0;

    if (isOfferer) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      await set(ref(db, `${signalPath}/offer`), {
        type: offer.type,
        sdp: offer.sdp
      });

      const stopAnswer = onValue(
        ref(db, `${signalPath}/answer`),
        async snap => {
          const answer = snap.val();

          if (
            !answer ||
            pc.remoteDescription ||
            cameraPeers.get(peerUid) !== data
          ) {
            return;
          }

          try {
            await pc.setRemoteDescription(answer);
            await flushCandidates();
          } catch (error) {
            console.error(error);
          }
        }
      );

      data.stops.push(stopAnswer);

    } else {
      const stopOffer = onValue(
        ref(db, `${signalPath}/offer`),
        async snap => {
          const offer = snap.val();

          if (
            !offer ||
            pc.remoteDescription ||
            cameraPeers.get(peerUid) !== data
          ) {
            return;
          }

          try {
            await pc.setRemoteDescription(offer);
            await flushCandidates();

            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);

            await set(ref(db, `${signalPath}/answer`), {
              type: answer.type,
              sdp: answer.sdp
            });

          } catch (error) {
            console.error(error);
          }
        }
      );

      data.stops.push(stopOffer);
    }

  } finally {
    pendingCameraPeers.delete(peerUid);
  }
}

/* ==========================================
   19. CLOSE CAMERA CONNECTION
========================================== */

function closeCameraPeer(uid, data) {
  data.stops.forEach(stop => stop());

  data.pc.close();

  if (cameraPeers.get(uid) === data) {
    cameraPeers.delete(uid);
  }

  document.getElementById(`videoTile_${uid}`)?.remove();
}

/* ==========================================
   20. START NETMIRROR TAB SHARING
========================================== */

async function startScreenShare() {
  const user = auth.currentUser;

  if (!callActive || !activeRoomCode || !user) {
    showToast("Join the video call before sharing.");
    return;
  }

  if (screenStream) return;

  startShareBtn.disabled = true;

  let claimedSession = null;

  try {
    // Browser displays a native picker for tab, window or screen.
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        frameRate: { ideal: 30, max: 60 }
      },
      audio: true
    });

    screenStream = stream;

    const session =
      Date.now() + "_" + Math.random().toString(36).slice(2, 9);

    screenSession = session;
    claimedSession = session;

    const activeRef = ref(
      db,
      `rooms/${activeRoomCode}/activeScreen`
    );

    // Avoid competing screen sharers.
    const claim = await runTransaction(activeRef, current => {
      if (current) return;

      return {
        uid: user.uid,
        session,
        name: user.displayName || "Host",
        startedAt: Date.now()
      };
    });

    if (!claim.committed) {
      throw new Error("Someone else is already sharing the screen.");
    }

    await onDisconnect(activeRef).remove();

    await update(
      ref(db, `rooms/${activeRoomCode}/callParticipants/${user.uid}`),
      {
        screenSession: session,
        screenName: user.displayName || "Host"
      }
    );

    screenVideo.srcObject = screenStream;
    screenVideo.muted = true;
    screenVideo.controls = false;

    screenVideo.classList.remove("hidden");
    screenEmpty.classList.add("hidden");

    screenShareStatus.textContent =
      "You are sharing your NetMirror browser tab";

    stopShareBtn.disabled = false;

    showToast(
      "Choose NetMirror tab and enable Share tab audio if available."
    );

    screenStream.getVideoTracks()[0].addEventListener(
      "ended",
      () => {
        if (screenSession === session) {
          stopScreenShare();
        }
      },
      { once: true }
    );

    // Connect this screen to existing participants.
    const participantsSnapshot = await get(
      ref(db, `rooms/${activeRoomCode}/callParticipants`)
    );

    const participants = participantsSnapshot.val() || {};

    for (const uid of Object.keys(participants)) {
      if (uid !== user.uid && screenSession === session) {
        await connectScreenSender(uid, session);
      }
    }

  } catch (error) {
    console.error("Screen sharing error:", error);

    if (screenStream) {
      screenStream.getTracks().forEach(track => track.stop());
    }

    screenStream = null;
    screenSession = null;

    if (claimedSession) {
      await update(
        ref(db, `rooms/${activeRoomCode}/callParticipants/${user.uid}`),
        {
          screenSession: null,
          screenName: null
        }
      ).catch(() => {});

      const activeRef = ref(
        db,
        `rooms/${activeRoomCode}/activeScreen`
      );

      const current = (await get(activeRef)).val();

      if (
        current?.uid === user.uid &&
        current?.session === claimedSession
      ) {
        await onDisconnect(activeRef).cancel().catch(() => {});
        await remove(activeRef).catch(() => {});
      }
    }

    clearScreenDisplay();
    startShareBtn.disabled = !callActive;
    stopShareBtn.disabled = true;

    showToast("Screen share failed: " + error.message);
  }
}

/* ==========================================
   21. SEND SCREEN TO PARTICIPANT
========================================== */

async function connectScreenSender(peerUid, session) {
  if (!callActive || !screenStream || !session) return;

  const old = screenPeers.get(peerUid);

  if (old?.role === "sender" && old.session === session) return;

  if (old) {
    closeScreenPeer(peerUid, old);
  }

  if (pendingScreenPeers.has(peerUid)) return;

  pendingScreenPeers.add(peerUid);

  try {
    const user = auth.currentUser;
    if (!user) return;

    const signalPath = makeScreenPath(
      session,
      user.uid,
      peerUid
    );

    const pc = new RTCPeerConnection(rtcConfig);

    const data = {
      pc,
      session,
      role: "sender",
      stops: [],
      pending: []
    };

    screenPeers.set(peerUid, data);

    screenStream.getTracks().forEach(track => {
      pc.addTrack(track, screenStream);
    });

    pc.onicecandidate = event => {
      if (event.candidate) {
        push(
          ref(db, `${signalPath}/candidates/${user.uid}`),
          event.candidate.toJSON()
        ).catch(console.error);
      }
    };

    const stopCandidates = onChildAdded(
      ref(db, `${signalPath}/candidates/${peerUid}`),
      async snap => {
        if (screenPeers.get(peerUid) !== data) return;

        const value = snap.val();
        if (!value) return;

        const candidate = new RTCIceCandidate(value);

        if (pc.remoteDescription) {
          try {
            await pc.addIceCandidate(candidate);
          } catch (error) {
            console.warn(error);
          }
        } else {
          data.pending.push(candidate);
        }
      }
    );

    data.stops.push(stopCandidates);

    async function flushCandidates() {
      for (const candidate of data.pending) {
        try {
          await pc.addIceCandidate(candidate);
        } catch (error) {
          console.warn(error);
        }
      }

      data.pending = [];
    }

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    await set(ref(db, `${signalPath}/offer`), {
      type: offer.type,
      sdp: offer.sdp
    });

    const stopAnswer = onValue(
      ref(db, `${signalPath}/answer`),
      async snap => {
        const answer = snap.val();

        if (
          !answer ||
          pc.remoteDescription ||
          screenPeers.get(peerUid) !== data
        ) {
          return;
        }

        try {
          await pc.setRemoteDescription(answer);
          await flushCandidates();
        } catch (error) {
          console.error(error);
        }
      }
    );

    data.stops.push(stopAnswer);

  } finally {
    pendingScreenPeers.delete(peerUid);
  }
}

/* ==========================================
   22. RECEIVE SCREEN FROM HOST
========================================== */

async function connectScreenReceiver(ownerUid, info) {
  if (!callActive || !info.screenSession) return;

  const session = info.screenSession;
  const old = screenPeers.get(ownerUid);

  if (old?.role === "receiver" && old.session === session) return;

  if (old) {
    closeScreenPeer(ownerUid, old);
  }

  if (pendingScreenPeers.has(ownerUid)) return;

  pendingScreenPeers.add(ownerUid);

  try {
    const user = auth.currentUser;
    if (!user) return;

    const signalPath = makeScreenPath(
      session,
      ownerUid,
      user.uid
    );

    const pc = new RTCPeerConnection(rtcConfig);

    const data = {
      pc,
      session,
      role: "receiver",
      stops: [],
      pending: []
    };

    screenPeers.set(ownerUid, data);

    pc.ontrack = event => {
      if (
        screenPeers.get(ownerUid) !== data ||
        !callActive
      ) {
        return;
      }

      const receivedStream = event.streams?.[0];

      if (!receivedStream) return;

      screenVideo.srcObject = receivedStream;
      screenVideo.muted = false;
      screenVideo.controls = false;

      screenVideo.classList.remove("hidden");
      screenEmpty.classList.add("hidden");

      screenShareStatus.textContent =
        `${info.screenName || info.name || "Host"} is sharing the movie`;

      screenVideo.play().catch(() => {
        showToast("Click the movie screen to start playback.");
      });
    };

    pc.onicecandidate = event => {
      if (event.candidate) {
        push(
          ref(db, `${signalPath}/candidates/${user.uid}`),
          event.candidate.toJSON()
        ).catch(console.error);
      }
    };

    const stopCandidates = onChildAdded(
      ref(db, `${signalPath}/candidates/${ownerUid}`),
      async snap => {
        if (screenPeers.get(ownerUid) !== data) return;

        const value = snap.val();
        if (!value) return;

        const candidate = new RTCIceCandidate(value);

        if (pc.remoteDescription) {
          try {
            await pc.addIceCandidate(candidate);
          } catch (error) {
            console.warn(error);
          }
        } else {
          data.pending.push(candidate);
        }
      }
    );

    data.stops.push(stopCandidates);

    async function flushCandidates() {
      for (const candidate of data.pending) {
        try {
          await pc.addIceCandidate(candidate);
        } catch (error) {
          console.warn(error);
        }
      }

      data.pending = [];
    }

    const stopOffer = onValue(
      ref(db, `${signalPath}/offer`),
      async snap => {
        const offer = snap.val();

        if (
          !offer ||
          pc.remoteDescription ||
          screenPeers.get(ownerUid) !== data
        ) {
          return;
        }

        try {
          await pc.setRemoteDescription(offer);
          await flushCandidates();

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);

          await set(ref(db, `${signalPath}/answer`), {
            type: answer.type,
            sdp: answer.sdp
          });

        } catch (error) {
          console.error("Screen connection error:", error);
        }
      }
    );

    data.stops.push(stopOffer);

  } finally {
    pendingScreenPeers.delete(ownerUid);
  }
}

/* ==========================================
   23. CLOSE SCREEN PEER
========================================== */

function closeScreenPeer(uid, data) {
  data.stops.forEach(stop => stop());

  data.pc.close();

  if (screenPeers.get(uid) === data) {
    screenPeers.delete(uid);
  }
}

/* ==========================================
   24. CLEAR MOVIE SCREEN
========================================== */

function clearScreenDisplay() {
  screenVideo.pause();
  screenVideo.srcObject = null;

  screenVideo.classList.add("hidden");
  screenEmpty.classList.remove("hidden");

  screenShareStatus.textContent =
    "Waiting for the host to share NetMirror";
}

/* ==========================================
   25. STOP SCREEN SHARING
========================================== */

async function stopScreenShare() {
  if (!screenStream && !screenSession) return;

  const user = auth.currentUser;
  const roomCode = activeRoomCode;
  const oldSession = screenSession;
  const oldStream = screenStream;

  screenStream = null;
  screenSession = null;

  if (oldStream) {
    oldStream.getTracks().forEach(track => track.stop());
  }

  // Close outgoing screen connections.
  for (const [uid, data] of [...screenPeers.entries()]) {
    if (data.role === "sender") {
      closeScreenPeer(uid, data);
    }
  }

  if (roomCode && user) {
    await update(
      ref(db, `rooms/${roomCode}/callParticipants/${user.uid}`),
      {
        screenSession: null,
        screenName: null
      }
    ).catch(console.error);

    const activeRef = ref(
      db,
      `rooms/${roomCode}/activeScreen`
    );

    const current = (await get(activeRef)).val();

    if (
      current?.uid === user.uid &&
      current?.session === oldSession
    ) {
      await onDisconnect(activeRef).cancel().catch(() => {});
      await remove(activeRef).catch(console.error);
    }
  }

  clearScreenDisplay();

  startShareBtn.disabled = !callActive;
  stopShareBtn.disabled = true;

  showToast("Screen sharing stopped.");
}

/* ==========================================
   26. FULLSCREEN MOVIE WITH CAMERA OVERLAY
========================================== */

function restoreVideoGrid() {
  if (videoGridPlaceholder?.parentNode) {
    videoGridPlaceholder.parentNode.insertBefore(
      videoGrid,
      videoGridPlaceholder
    );

    videoGridPlaceholder.remove();
  }

  videoGridPlaceholder = null;

  fullscreenExitButton?.remove();
  fullscreenExitButton = null;

  fullScreenBtn.textContent = "⛶ Fullscreen movie";
}

fullScreenBtn.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement === screenStage) {
      await document.exitFullscreen();
      return;
    }

    if (document.fullscreenElement) {
      showToast("Exit the current fullscreen first.");
      return;
    }

    // Move the real camera tiles into the fullscreen movie stage.
    // The same video elements and streams are retained.
    videoGridPlaceholder = document.createComment(
      "Original video grid location"
    );

    videoGrid.parentNode.insertBefore(
      videoGridPlaceholder,
      videoGrid
    );

    fullscreenCameraSlot.appendChild(videoGrid);

    fullscreenExitButton = document.createElement("button");

    fullscreenExitButton.className = "fullscreen-exit-btn";
    fullscreenExitButton.textContent = "✕ Exit fullscreen";

    fullscreenExitButton.addEventListener("click", () => {
      document.exitFullscreen().catch(console.error);
    });

    screenStage.appendChild(fullscreenExitButton);

    await screenStage.requestFullscreen();

    fullScreenBtn.textContent = "Fullscreen active";

  } catch (error) {
    console.error(error);
    restoreVideoGrid();
    showToast("Fullscreen failed: " + error.message);
  }
});

document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) {
    restoreVideoGrid();
  }
});

/* ==========================================
   27. MICROPHONE CONTROL
========================================== */

muteBtn.addEventListener("click", () => {
  if (!localStream) return;

  const track = localStream.getAudioTracks()[0];
  if (!track) return;

  track.enabled = !track.enabled;

  muteBtn.textContent = track.enabled
    ? "🎙 Mute"
    : "🔇 Unmute";
});

/* ==========================================
   28. CAMERA CONTROL
========================================== */

cameraBtn.addEventListener("click", () => {
  if (!localStream) return;

  const track = localStream.getVideoTracks()[0];
  if (!track) return;

  track.enabled = !track.enabled;

  cameraBtn.textContent = track.enabled
    ? "📷 Camera off"
    : "📷 Camera on";
});

/* ==========================================
   29. LEAVE VIDEO CALL
========================================== */

async function leaveVideoCall() {
  if (!callActive && !localStream && !screenStream) return;

  if (screenStream || screenSession) {
    await stopScreenShare();
  }

  callActive = false;

  if (document.fullscreenElement === screenStage) {
    await document.exitFullscreen().catch(() => {});
  }

  if (stopCallParticipants) {
    stopCallParticipants();
    stopCallParticipants = null;
  }

  const user = auth.currentUser;
  const roomCode = activeRoomCode;

  if (roomCode && user) {
    await remove(
      ref(db, `rooms/${roomCode}/callParticipants/${user.uid}`)
    ).catch(console.error);
  }

  for (const [uid, data] of [...cameraPeers.entries()]) {
    closeCameraPeer(uid, data);
  }

  for (const [uid, data] of [...screenPeers.entries()]) {
    closeScreenPeer(uid, data);
  }

  if (localStream) {
    localStream.getTracks().forEach(track => track.stop());
    localStream = null;
  }

  videoGrid.innerHTML = `
    <div class="video-placeholder">
      Camera tiles will appear here when you join the call.
    </div>
  `;

  $("callMemberCount").textContent = "0 in call";

  startCallBtn.disabled = false;
  startCallBtn.textContent = "Join call";

  muteBtn.disabled = true;
  muteBtn.textContent = "🎙 Mute";

  cameraBtn.disabled = true;
  cameraBtn.textContent = "📷 Camera off";

  leaveCallBtn.disabled = true;
  startShareBtn.disabled = true;
  stopShareBtn.disabled = true;

  clearScreenDisplay();

  showToast("You left the video call.");
}

startCallBtn.addEventListener("click", startVideoCall);
leaveCallBtn.addEventListener("click", leaveVideoCall);

startShareBtn.addEventListener("click", startScreenShare);
stopShareBtn.addEventListener("click", stopScreenShare);

/* ==========================================
   30. LEAVE ROOM
========================================== */

async function leaveRoom(showHome = true) {
  const user = auth.currentUser;
  const oldRoomCode = activeRoomCode;

  if (callActive || localStream || screenStream) {
    await leaveVideoCall();
  }

  if (stopMessagesListener) {
    stopMessagesListener();
    stopMessagesListener = null;
  }

  if (stopLinkListener) {
    stopLinkListener();
    stopLinkListener = null;
  }

  if (stopMembersListener) {
    stopMembersListener();
    stopMembersListener = null;
  }

  if (oldRoomCode && user) {
    await remove(
      ref(db, `rooms/${oldRoomCode}/members/${user.uid}`)
    ).catch(console.error);
  }

  activeRoomCode = null;

  if (showHome) {
    $("roomView").classList.add("hidden");
    $("homeView").classList.remove("hidden");
  }
}

/* ==========================================
   31. LEAVE ROOM BUTTON
========================================== */

leaveRoomBtn.addEventListener("click", async () => {
  await leaveRoom(true);
  showToast("You left the room.");
});

/* ==========================================
   32. LOGOUT
========================================== */

logoutBtn.addEventListener("click", async () => {
  try {
    await leaveRoom(false);
    await signOut(auth);
  } catch (error) {
    console.error(error);
    showToast("Logout failed: " + error.message);
  }
});

/* ==========================================
   33. INITIAL BUTTON STATES
========================================== */

startCallBtn.disabled = false;
muteBtn.disabled = true;
cameraBtn.disabled = true;
leaveCallBtn.disabled = true;

startShareBtn.disabled = true;
stopShareBtn.disabled = true;

screenVideo.controls = false;

setMode("login");

console.log("WatchTogether initialized successfully!");
