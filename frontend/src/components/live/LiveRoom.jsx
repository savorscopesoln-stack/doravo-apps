import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Room, RoomEvent, Track, VideoPresets, VideoQuality, ConnectionQuality } from "livekit-client";
import {
  Mic, MicOff, Video, VideoOff, MonitorUp, MonitorX, PenTool, FileText, Hand, MessageSquare, Users, BarChart3, LogOut, PhoneOff,
  Lock, Unlock, VolumeX, Volume2, Wifi, WifiOff, Signal, ChevronLeft, ChevronRight, Plus, Eraser, Undo2, Trash2, Pin, PinOff, Send,
  Download, Smile, Feather, Loader2, Radio, Clock, UserX, MicVocal, CheckCircle2, X, Presentation, Layers, Gauge,
} from "lucide-react";
import { ConfirmProvider, useConfirm } from "../dashboard/DashboardKit";
import Whiteboard from "./Whiteboard";
import NotesStage from "./NotesStage";
import { TOPIC, encodeMsg, makeDecoder, uid, boardKey, boardLabel, REACTIONS, PEN_COLORS, fmtClock, fmtWhen, errText, personKind, roleText, fmtSize } from "./liveUtil";

/* =========================================================================
   THE LIVE CLASSROOM (update 35)
   Video, voice and the shared screen travel teacher -> LiveKit relay -> students (nothing is
   recorded or stored). Everything else — chat, hands, polls, the whiteboard, which note page is
   showing — is a few bytes over LiveKit's data channel, so a student on a weak connection can switch
   on "Data saver" (no cameras, a lighter screen share) and still follow the notes and board perfectly.
   Students join as watchers; the teacher invites a student to speak (microphone, and camera when the
   classroom allows it). Attendance is a heartbeat every 30 s. When the teacher ends the lesson the
   board pages, chat and poll results are saved as the lesson recap.
========================================================================= */
export default function LiveRoom(props) {
  return <ConfirmProvider><RoomInner {...props} /></ConfirmProvider>;
}

function RoomInner({ api, sessionId, onExit, exitLabel = "Back" }) {
  const confirm = useConfirm();
  const [info, setInfo] = useState(null);
  const [loadErr, setLoadErr] = useState("");
  const [phase, setPhase] = useState("loading"); // loading | lobby | connecting | in | ended | left
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [tick, setTick] = useState(0);
  const bump = useCallback(() => setTick((t) => t + 1), []);
  const roomRef = useRef(null);
  const decode = useMemo(() => makeDecoder(), []);
  const isHost = info?.role === "host";
  const isObserver = info?.role === "observer";
  const sess = info?.session;

  // classroom state
  const [stage, setStage] = useState({ mode: "cam", board: 1 });
  const boards = useRef({}); // key -> strokes[]
  const [boardsV, setBoardsV] = useState(0);
  const [boardCount, setBoardCount] = useState(1);
  const [pages, setPages] = useState({}); // noteId -> pages
  const [chat, setChat] = useState([]);
  const [pinned, setPinned] = useState(null);
  const [chatOn, setChatOn] = useState(true);
  const [drawOn, setDrawOn] = useState(false);
  const [hands, setHands] = useState({}); // identity -> { name, at }
  const [myHand, setMyHand] = useState(false);
  const [polls, setPolls] = useState([]); // { id, q, options, correct, open, votes[] }
  const [myVotes, setMyVotes] = useState({});
  const votes = useRef({}); // host: pollId -> { identity: choice }
  const [reactions, setReactions] = useState([]);
  const [side, setSide] = useState("chat");
  const [saver, setSaver] = useState(false);
  const saverRef = useRef(false);
  const [quality, setQuality] = useState("unknown");
  const [reconnecting, setReconnecting] = useState(false);
  const [needAudio, setNeedAudio] = useState(false);
  const [locked, setLocked] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const [pen, setPen] = useState({ color: "#111111", width: 3, eraser: false });
  const [now, setNow] = useState(Date.now());
  const [preview, setPreview] = useState({ cam: true, mic: true });
  const [chatText, setChatText] = useState("");
  const [asQuestion, setAsQuestion] = useState(false);
  const [unread, setUnread] = useState(0);
  const stageRef = useRef(stage); stageRef.current = stage;
  const sideRef = useRef(side); sideRef.current = side;
  const stateRef = useRef({}); stateRef.current = { chat, pinned, chatOn, drawOn, polls, boardCount };
  const ended = useRef(false);

  const say = useCallback((t) => { setToast(t); window.clearTimeout(say.t); say.t = window.setTimeout(() => setToast(""), 3500); }, []);

  /* ---------- load the lesson ---------- */
  const load = useCallback(async () => {
    try {
      const r = await api.get(`/live/room/${sessionId}`);
      setInfo(r.data); setLoadErr("");
      setLocked(!!r.data.session.locked);
      setChatOn(r.data.room.settings?.chat !== false);
      setDrawOn(!!r.data.room.settings?.studentsDraw);
      if (r.data.session.status === "ended") setPhase("ended");
      else setPhase((p) => (p === "loading" ? "lobby" : p));
      return r.data;
    } catch (e) { setLoadErr(errText(e, "Could not open this lesson.")); setPhase("loading"); return null; }
  }, [api, sessionId]);
  useEffect(() => { load(); }, [load]);

  // waiting room: check every 8 s until the teacher starts, then step in by itself
  const autoJoin = useRef(false);
  useEffect(() => { if (info && !isHost && info.waiting) autoJoin.current = true; }, [info, isHost]);
  useEffect(() => {
    if (phase === "lobby" && info && !isHost && info.canJoin && autoJoin.current && !busy) { autoJoin.current = false; join(); }
  });
  useEffect(() => {
    if (phase !== "lobby" || !info || info.canJoin || isHost) return undefined;
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [phase, info, isHost, load]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  /* ---------- sending ---------- */
  const send = useCallback((msg, to) => {
    const room = roomRef.current;
    if (!room || room.state !== "connected") return;
    for (const pkt of encodeMsg(msg)) {
      room.localParticipant.publishData(pkt, { reliable: true, topic: TOPIC, destinationIdentities: to ? (Array.isArray(to) ? to : [to]) : undefined }).catch(() => {});
    }
  }, []);
  const hostIds = () => { const room = roomRef.current; if (!room) return []; return [...room.remoteParticipants.values()].filter((p) => personKind(p) === "host").map((p) => p.identity); };

  /* ---------- boards ---------- */
  const applyDraw = useCallback((k, d, mine = false) => {
    const list = boards.current[k] || (boards.current[k] = []);
    let s = list.find((x) => x.id === d.id);
    if (!s) { s = { id: d.id, c: d.c, w: d.w, e: !!d.e, p: [], mine }; list.push(s); }
    if (Array.isArray(d.p) && d.p.length) s.p.push(...d.p);
    setBoardsV((v) => v + 1);
  }, []);
  const onDraw = useCallback((d) => {
    const k = boardKey(stageRef.current);
    applyDraw(k, d, true);
    send({ t: "draw", k, id: d.id, c: d.c, w: d.w, e: d.e, p: d.p });
  }, [applyDraw, send]);
  const undo = () => {
    const k = boardKey(stage);
    const list = boards.current[k] || [];
    let i = -1;
    for (let j = list.length - 1; j >= 0; j -= 1) if (list[j].mine) { i = j; break; }
    if (i < 0 && isHost) i = list.length - 1;
    if (i < 0) return;
    const id = list[i].id; list.splice(i, 1); setBoardsV((v) => v + 1); send({ t: "undo", k, id });
  };
  const clearBoard = async () => {
    if (!(await confirm("Clear everything drawn on this page for everyone?", { confirmLabel: "Clear", danger: true }))) return;
    const k = boardKey(stage); boards.current[k] = []; setBoardsV((v) => v + 1); send({ t: "clear", k });
  };

  /* ---------- the host tells newcomers what is going on ---------- */
  const snapshot = useCallback(() => {
    const s = stateRef.current;
    return { t: "state", stage: stageRef.current, boards: boards.current, chat: s.chat.slice(-60), pinned: s.pinned, chatOn: s.chatOn, drawOn: s.drawOn, polls: s.polls, boardCount: s.boardCount };
  }, []);

  /* ---------- receiving ---------- */
  const onData = useCallback((payload, participant, _kind, topic) => {
    if (topic && topic !== TOPIC) return;
    const m = decode(payload);
    if (!m || !m.t) return;
    const from = participant?.identity || "";
    const fromName = participant?.name || participant?.identity || "Someone";
    const fromHost = participant ? personKind(participant) === "host" : false;
    switch (m.t) {
      case "chat":
        setChat((c) => [...c.slice(-400), { id: m.id, from, n: fromName, text: String(m.text || "").slice(0, 1000), q: !!m.q, at: Date.now(), host: fromHost }]);
        if (sideRef.current !== "chat") setUnread((u) => u + 1);
        break;
      case "pin": if (fromHost) setPinned(m.id || null); break;
      case "hand":
        if (m.to) { if (fromHost && m.to === roomRef.current?.localParticipant?.identity) setMyHand(!!m.up); break; }
        setHands((h) => { const n = { ...h }; if (m.up) n[from] = { name: fromName, at: Date.now() }; else delete n[from]; return n; });
        break;
      case "react": setReactions((r) => [...r.slice(-20), { id: uid(), e: String(m.e).slice(0, 4), n: fromName, x: 10 + Math.random() * 70 }]); break;
      case "stage": if (fromHost) setStage(m.stage || { mode: "cam" }); break;
      case "draw": if (fromHost || stateRef.current.drawOn) applyDraw(m.k, m); break;
      case "undo": { const l = boards.current[m.k]; if (l) { const i = l.findIndex((x) => x.id === m.id); if (i >= 0) { l.splice(i, 1); setBoardsV((v) => v + 1); } } break; }
      case "clear": if (fromHost) { boards.current[m.k] = []; setBoardsV((v) => v + 1); } break;
      case "boards": if (fromHost) setBoardCount(m.n || 1); break;
      case "settings": if (fromHost) { if (typeof m.chat === "boolean") setChatOn(m.chat); if (typeof m.draw === "boolean") setDrawOn(m.draw); } break;
      case "poll": if (fromHost && m.poll) setPolls((ps) => { const i = ps.findIndex((p) => p.id === m.poll.id); if (i < 0) { setSide("polls"); return [...ps, m.poll]; } const n = [...ps]; n[i] = { ...n[i], ...m.poll }; return n; }); break;
      case "vote":
        if (roomRef.current && info?.role === "host") {
          const box = votes.current[m.id] || (votes.current[m.id] = {});
          box[from] = m.choice;
          setPolls((ps) => ps.map((p) => {
            if (p.id !== m.id || !p.open) return p;
            const v = p.options.map(() => 0); for (const c of Object.values(box)) if (Number.isInteger(c) && c >= 0 && c < v.length) v[c] += 1;
            return { ...p, votes: v };
          }));
        }
        break;
      case "speak":
        if (fromHost && m.to === roomRef.current?.localParticipant?.identity) { say(m.allowed ? "The teacher invited you to speak. Switch on your microphone." : "The teacher ended your turn to speak."); if (!m.allowed) setMyHand(false); }
        break;
      case "hello": if (info?.role === "host") send(snapshot(), from); break;
      case "state":
        if (!fromHost) break;
        if (m.stage) setStage(m.stage);
        if (m.boards && typeof m.boards === "object") { for (const l of Object.values(m.boards)) if (Array.isArray(l)) for (const st of l) st.mine = false; boards.current = m.boards; setBoardsV((v) => v + 1); }
        if (Array.isArray(m.chat)) setChat((c) => (c.length ? c : m.chat));
        if ("pinned" in m) setPinned(m.pinned);
        if (typeof m.chatOn === "boolean") setChatOn(m.chatOn);
        if (typeof m.drawOn === "boolean") setDrawOn(m.drawOn);
        if (Array.isArray(m.polls)) setPolls(m.polls);
        if (m.boardCount) setBoardCount(m.boardCount);
        break;
      case "end": if (fromHost) { ended.current = true; setPhase("ended"); try { roomRef.current?.disconnect(); } catch { /* ignore */ } } break;
      default: break;
    }
  }, [decode, applyDraw, send, snapshot, say, info?.role]);

  // keep the poll results flowing to students (host, at most once a second)
  useEffect(() => {
    if (!isHost) return undefined;
    const t = setInterval(() => { for (const p of stateRef.current.polls) if (p.open && p.dirty !== p.votes?.join(",")) { p.dirty = p.votes?.join(","); send({ t: "poll", poll: { id: p.id, votes: p.votes } }); } }, 1000);
    return () => clearInterval(t);
  }, [isHost, send]);

  /* phones (and the Android app) cannot share a screen: hide the button there; teach with Notes and Board instead */
  const canShareScreen = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;
  /* ---------- data saver: no cameras, light screen share ---------- */
  const applySaver = useCallback(() => {
    const room = roomRef.current; if (!room) return;
    const on = saverRef.current;
    for (const p of room.remoteParticipants.values()) {
      for (const pub of p.trackPublications.values()) {
        if (pub.kind !== Track.Kind.Video) continue;
        if (pub.source === Track.Source.ScreenShare) { try { pub.setSubscribed(true); pub.setVideoQuality(on ? VideoQuality.LOW : VideoQuality.HIGH); } catch { /* ignore */ } continue; }
        const teacherCamOnStage = personKind(p) === "host" && stageRef.current.mode === "cam";
        try {
          if (on && !teacherCamOnStage) pub.setSubscribed(false);
          else { pub.setSubscribed(true); pub.setVideoQuality(on ? VideoQuality.LOW : VideoQuality.HIGH); }
        } catch { /* ignore */ }
      }
    }
  }, []);
  useEffect(() => { saverRef.current = saver; applySaver(); bump(); }, [saver, stage.mode, applySaver, bump]);

  /* ---------- connect ---------- */
  async function join() {
    setBusy(true);
    try {
      let data = info;
      if (isHost && data.session.status === "scheduled") {
        await api.post(`/live/teach/sessions/${sessionId}/start`);
        data = await load();
      } else if (!data.livekit) data = await load();
      if (!data || !data.livekit) { say(data?.reason || "This lesson cannot be joined yet."); return; }
      setPhase("connecting");
      const room = new Room({
        adaptiveStream: true, dynacast: true,
        videoCaptureDefaults: { resolution: VideoPresets.h540.resolution },
        publishDefaults: {
          simulcast: true, videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
          screenShareEncoding: { maxBitrate: 1500000, maxFramerate: 15 },
          dtx: true, red: true,
        },
      });
      roomRef.current = room;
      room
        .on(RoomEvent.DataReceived, onData)
        .on(RoomEvent.ParticipantConnected, (p) => { bump(); if (data.role === "host") window.setTimeout(() => send(snapshot(), p.identity), 600); })
        .on(RoomEvent.ParticipantDisconnected, (p) => { setHands((h) => { const n = { ...h }; delete n[p.identity]; return n; }); bump(); })
        .on(RoomEvent.TrackSubscribed, () => { applySaver(); bump(); })
        .on(RoomEvent.TrackUnsubscribed, bump).on(RoomEvent.TrackMuted, bump).on(RoomEvent.TrackUnmuted, bump)
        .on(RoomEvent.TrackPublished, () => { applySaver(); bump(); }).on(RoomEvent.TrackUnpublished, bump)
        .on(RoomEvent.LocalTrackPublished, bump).on(RoomEvent.LocalTrackUnpublished, (pub) => {
          if (pub.source === Track.Source.ScreenShare && data.role === "host" && stageRef.current.mode === "screen") { const s = { ...stageRef.current, mode: "cam" }; setStage(s); send({ t: "stage", stage: s }); }
          bump();
        })
        .on(RoomEvent.ActiveSpeakersChanged, bump)
        .on(RoomEvent.ConnectionQualityChanged, (q, p) => { if (p.isLocal) { setQuality(q); if (q === ConnectionQuality.Poor && !saverRef.current && data.role !== "host") say("Your connection is weak. Switch on Data saver to keep the sound and notes smooth."); } })
        .on(RoomEvent.Reconnecting, () => setReconnecting(true)).on(RoomEvent.Reconnected, () => { setReconnecting(false); if (data.role !== "host") window.setTimeout(() => send({ t: "hello" }, hostIds()), 500); })
        .on(RoomEvent.AudioPlaybackStatusChanged, () => setNeedAudio(!room.canPlaybackAudio))
        .on(RoomEvent.ParticipantPermissionsChanged, (_prev, p) => { if (p && p.isLocal) { const can = !!p.permissions?.canPublish; setCanSpeak(can); if (!can) setMyHand(false); bump(); } })
        .on(RoomEvent.Disconnected, () => { if (!ended.current) setPhase((ph) => (ph === "in" || ph === "connecting" ? "left" : ph)); });
      await room.connect(data.livekit.url, data.livekit.token, { autoSubscribe: true });
      setCanSpeak(!!room.localParticipant.permissions?.canPublish);
      setPhase("in");
      try { await room.startAudio(); } catch { /* the "tap for sound" button covers this */ }
      setNeedAudio(!room.canPlaybackAudio);
      if (data.role === "host") {
        if (preview.mic) room.localParticipant.setMicrophoneEnabled(true).catch(() => say("Could not open your microphone. Allow it in the browser."));
        if (preview.cam) room.localParticipant.setCameraEnabled(true).catch(() => say("Could not open your camera. Allow it in the browser."));
      } else {
        window.setTimeout(() => send({ t: "hello" }, hostIds()), 800);
      }
      heartbeat();
    } catch (e) {
      setPhase("lobby");
      say(errText(e, e?.message ? `Could not connect: ${e.message}` : "Could not connect to the live lesson."));
    } finally { setBusy(false); }
  }

  /* ---------- attendance heartbeat ---------- */
  const heartbeat = useCallback(async () => {
    try {
      const room = roomRef.current;
      const r = await api.post(`/live/room/${sessionId}/heartbeat`, { count: room ? room.remoteParticipants.size + 1 : 1 });
      if (r.data && r.data.status && r.data.status !== "live" && info?.role !== "host") { ended.current = true; setPhase("ended"); try { room?.disconnect(); } catch { /* ignore */ } }
    } catch { /* attendance is best-effort */ }
  }, [api, sessionId, info?.role]);
  useEffect(() => {
    if (phase !== "in") return undefined;
    const t = setInterval(heartbeat, 30000);
    return () => clearInterval(t);
  }, [phase, heartbeat]);
  useEffect(() => () => { try { roomRef.current?.disconnect(); } catch { /* ignore */ } }, []);

  /* ---------- actions ---------- */
  const lp = () => roomRef.current?.localParticipant;
  const toggleMic = async () => { try { await lp().setMicrophoneEnabled(!lp().isMicrophoneEnabled); bump(); } catch { say("Could not open your microphone. Allow it in the browser settings."); } };
  const toggleCam = async () => { try { await lp().setCameraEnabled(!lp().isCameraEnabled); bump(); } catch { say("Could not open your camera. Allow it in the browser settings."); } };
  const toggleShare = async () => {
    const on = !lp().isScreenShareEnabled;
    try {
      await lp().setScreenShareEnabled(on, { audio: true, contentHint: "detail", resolution: { width: 1920, height: 1080, frameRate: 15 }, selfBrowserSurface: "exclude", surfaceSwitching: "include" });
      if (on) { const s = { ...stageRef.current, mode: "screen" }; setStage(s); send({ t: "stage", stage: s }); }
      bump();
    } catch (e) { if (!/Permission denied|NotAllowed|cancel/i.test(String(e?.message || e?.name))) say("Screen sharing did not start. Use Chrome, Edge or Firefox on a computer."); }
  };
  const setStageAll = (s) => { setStage(s); send({ t: "stage", stage: s }); };
  const sendChat = (e) => {
    e.preventDefault();
    const text = chatText.trim();
    if (!text) return;
    if (!chatOn && !isHost) { say("The teacher has paused the chat."); return; }
    const m = { t: "chat", id: uid(), text: text.slice(0, 1000), q: asQuestion };
    send(m);
    setChat((c) => [...c, { id: m.id, from: lp()?.identity, n: "You", text: m.text, q: m.q, at: Date.now(), mine: true, host: isHost }]);
    setChatText(""); setAsQuestion(false);
  };
  const raiseHand = () => { const up = !myHand; setMyHand(up); send({ t: "hand", up }, hostIds()); say(up ? "Hand raised. The teacher can see it." : "Hand lowered."); };
  const react = (e) => { send({ t: "react", e }); setReactions((r) => [...r.slice(-20), { id: uid(), e, n: "You", x: 10 + Math.random() * 70 }]); };
  useEffect(() => { if (!reactions.length) return undefined; const t = setTimeout(() => setReactions((r) => r.slice(1)), 3200); return () => clearTimeout(t); }, [reactions]);
  const moderate = async (action, identity, extra = {}) => {
    try { const r = await api.post(`/live/room/${sessionId}/moderate`, { action, identity, ...extra }); return r.data; } catch (e) { say(errText(e)); return null; }
  };
  const allowSpeak = async (identity, allowed) => {
    const r = await moderate(allowed ? "allowSpeak" : "revokeSpeak", identity);
    if (!r) return;
    send({ t: "speak", to: identity, allowed });
    if (allowed) { setHands((h) => { const n = { ...h }; delete n[identity]; return n; }); send({ t: "hand", to: identity, up: false }, identity); }
    say(allowed ? "Invited to speak." : "Turn to speak ended.");
  };
  const muteAll = async () => { const r = await moderate("muteAll"); if (r) say(`${r.muted || 0} microphone(s) muted.`); };
  const removeP = async (p) => { if (await confirm(`Remove ${p.name || p.identity} from the lesson?`, { confirmLabel: "Remove", danger: true })) { if (await moderate("remove", p.identity)) say("Removed."); } };
  const lowerHand = (identity) => { setHands((h) => { const n = { ...h }; delete n[identity]; return n; }); send({ t: "hand", to: identity, up: false }, identity); };
  const toggleLock = async () => { try { const r = await api.post(`/live/teach/sessions/${sessionId}/lock`, { locked: !locked }); setLocked(!!r.data.locked); say(r.data.locked ? "Locked: nobody new can join." : "Unlocked."); } catch (e) { say(errText(e)); } };
  const setChatAll = (v) => { setChatOn(v); send({ t: "settings", chat: v }); };
  const setDrawAll = (v) => { setDrawOn(v); send({ t: "settings", draw: v }); say(v ? "Students can draw on the board." : "Only you can draw."); };
  const pin = (id) => { setPinned(id); send({ t: "pin", id }); };
  const addBoard = () => { const n = boardCount + 1; setBoardCount(n); send({ t: "boards", n }); setStageAll({ mode: "board", board: n }); };

  function compileRecap() {
    const notes = info?.notes || [];
    const out = [];
    for (const [key, list] of Object.entries(boards.current)) {
      const strokes = (list || []).filter((s) => s.p && s.p.length >= 2).map((s) => ({ c: s.c, w: s.w, e: !!s.e, p: s.p.map((n) => Math.round(n * 10000) / 10000) }));
      if (!strokes.length) continue;
      const m = /^n(\d+)p(\d+)$/.exec(key);
      out.push({ key, label: boardLabel(key, notes), noteId: m ? Number(m[1]) : null, page: m ? Number(m[2]) : 1, strokes });
    }
    let recap = { boards: out, chat: chat.map((c) => ({ n: c.mine ? (info?.me?.name || "Teacher") : c.n, t: c.text, at: c.at, q: c.q })), polls: polls.map((p) => ({ q: p.q, options: p.options, votes: p.votes || [], correct: p.correct ?? null })) };
    while (JSON.stringify(recap).length > 1800000 && recap.boards.length) recap = { ...recap, boards: recap.boards.slice(0, -1) };
    return recap;
  }
  const endLesson = async () => {
    if (!(await confirm("End the lesson for everyone? The board pages, chat and poll results are saved as the recap.", { confirmLabel: "End lesson", danger: true }))) return;
    setBusy(true);
    try {
      send({ t: "end" });
      await api.post(`/live/teach/sessions/${sessionId}/end`, { recap: compileRecap() });
      ended.current = true;
      try { await roomRef.current?.disconnect(); } catch { /* ignore */ }
      setPhase("ended");
    } catch (e) { say(errText(e, "Could not end the lesson.")); } finally { setBusy(false); }
  };
  const leave = async () => {
    if (isHost && !(await confirm("Leave without ending? Students stay in the lesson and you can come back.", { confirmLabel: "Leave" }))) return;
    try { await roomRef.current?.disconnect(); } catch { /* ignore */ }
    ended.current = true;
    if (onExit) onExit();
  };
  const download = async (n) => {
    try {
      const r = await api.get(`/live/notes/${n.id}`, { params: { download: 1 }, responseType: "blob" });
      const url = URL.createObjectURL(r.data); const a = document.createElement("a"); a.href = url; a.download = n.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) { say(errText(e, "Could not download this note.")); }
  };

  /* ---------- derived ---------- */
  const room = roomRef.current;
  const people = useMemo(() => {
    if (!room) return [];
    const list = [room.localParticipant, ...room.remoteParticipants.values()];
    return list.map((p) => ({
      p, identity: p.identity, name: p.isLocal ? `${p.name || info?.me?.name || "You"} (you)` : (p.name || p.identity), role: personKind(p), isLocal: p.isLocal,
      speaking: p.isSpeaking, mic: p.getTrackPublication(Track.Source.Microphone), cam: p.getTrackPublication(Track.Source.Camera), screen: p.getTrackPublication(Track.Source.ScreenShare),
      canPublish: !!p.permissions?.canPublish,
    })).sort((a, b) => (a.role === "host" ? -1 : b.role === "host" ? 1 : 0) || a.name.localeCompare(b.name));
  }, [room, tick, info]); // eslint-disable-line react-hooks/exhaustive-deps
  const host = people.find((x) => x.role === "host");
  const screenPub = people.map((x) => x.screen).find((pub) => pub && pub.track && !pub.isMuted);
  const hostCam = host?.cam && host.cam.track && !host.cam.isMuted ? host.cam : null;
  const speakers = people.filter((x) => x.role !== "host" && x.cam && x.cam.track && !x.cam.isMuted);
  const elapsed = sess?.startedAt ? (now - new Date(sess.startedAt).getTime()) / 1000 : 0;
  const notes = info?.notes || [];
  const curNote = stage.mode === "note" ? notes.find((n) => n.id === stage.noteId) : null;
  const curKey = boardKey(stage);
  const curStrokes = useMemo(() => (boards.current[curKey] || []).slice(), [curKey, boardsV]); // eslint-disable-line react-hooks/exhaustive-deps
  const canDraw = isHost || (drawOn && !isObserver);
  const handList = Object.entries(hands).sort((a, b) => a[1].at - b[1].at);
  const shownChat = side === "qa" ? chat.filter((c) => c.q) : chat;
  const pinnedMsg = pinned ? chat.find((c) => c.id === pinned) : null;
  useEffect(() => { if (side === "chat") setUnread(0); }, [side]);

  /* ================= RENDER ================= */
  if (phase === "loading") {
    return (
      <Shell>
        <div className="lv-center">
          {loadErr ? (<><WifiOff size={36} /><h2>{loadErr}</h2><div className="lv-row"><button className="lv-btn" onClick={load}>Try again</button>{onExit && <button className="lv-btn ghost" onClick={onExit}>{exitLabel}</button>}</div></>)
            : (<><Loader2 className="lv-spin" size={34} /><p>Opening the lesson…</p></>)}
        </div>
      </Shell>
    );
  }

  if (phase === "ended" || phase === "left") {
    return (
      <Shell>
        <div className="lv-center">
          {phase === "ended" ? <CheckCircle2 size={44} color="#34d399" /> : <WifiOff size={40} />}
          <h2>{phase === "ended" ? "This lesson has ended" : "You left the lesson"}</h2>
          <p className="lv-muted">{info?.room?.title}{sess?.title ? ` — ${sess.title}` : ""}</p>
          {phase === "ended" && <p className="lv-muted">The board pages, chat and polls are saved in the recap. Open it from the class page.</p>}
          <div className="lv-row">
            {phase === "left" && <button className="lv-btn primary" onClick={() => { ended.current = false; setPhase("lobby"); load(); }}><Radio size={16} /> Rejoin</button>}
            {onExit && <button className="lv-btn" onClick={onExit}>{exitLabel}</button>}
          </div>
        </div>
      </Shell>
    );
  }

  if (phase === "lobby" || phase === "connecting") {
    const r = info.room;
    const startsAt = new Date(sess.startsAt).getTime();
    return (
      <Shell>
        <div className="lv-lobby">
          <div className="lv-lobby-card">
            <div className="lv-chip" style={{ background: r.color }}>{r.subject || "Live class"}</div>
            <h1>{r.title}</h1>
            <p className="lv-muted">{sess.title ? `${sess.title} · ` : ""}{fmtWhen(sess.startsAt)} · {sess.durationMin} min · {r.ownerName}</p>
            {!info.videoReady && (
              <div className="lv-note bad">{isHost ? "Live video is not switched on for Doravo yet (LiveKit keys missing on the server). Ask Doravo to finish the set-up." : "The live video service is not available right now. Please try again later."}</div>
            )}
            {isHost ? (
              <>
                <Preview cam={preview.cam} />
                <div className="lv-row">
                  <button className={`lv-round${preview.mic ? "" : " off"}`} onClick={() => setPreview((p) => ({ ...p, mic: !p.mic }))} aria-label="Microphone">{preview.mic ? <Mic size={18} /> : <MicOff size={18} />}</button>
                  <button className={`lv-round${preview.cam ? "" : " off"}`} onClick={() => setPreview((p) => ({ ...p, cam: !p.cam }))} aria-label="Camera">{preview.cam ? <Video size={18} /> : <VideoOff size={18} />}</button>
                </div>
                <button className="lv-btn primary big" disabled={busy || !info.videoReady} onClick={join}>
                  {busy || phase === "connecting" ? <Loader2 className="lv-spin" size={18} /> : <Radio size={18} />}
                  {sess.status === "scheduled" ? "Start the lesson now" : "Rejoin your lesson"}
                </button>
                {sess.status === "scheduled" && <p className="lv-muted small">Students are notified the moment you start.</p>}
              </>
            ) : info.canJoin ? (
              <>
                <label className="lv-check"><input type="checkbox" checked={saver} onChange={(e) => setSaver(e.target.checked)} /> <Feather size={15} /> Data saver (no cameras, lighter screen) — for weak connections or limited bundles</label>
                <button className="lv-btn primary big" disabled={busy || phase === "connecting"} onClick={join}>
                  {busy || phase === "connecting" ? <Loader2 className="lv-spin" size={18} /> : <Radio size={18} />} Join the lesson
                </button>
                <p className="lv-muted small">You join with your microphone and camera off. Raise your hand to ask the teacher to let you speak.</p>
              </>
            ) : (
              <div className="lv-waiting">
                {info.waiting ? <><span className="lv-pulse" /> <b>Waiting for the teacher to start…</b><span className="lv-muted small">This page joins by itself when the lesson begins.</span></>
                  : <><Clock size={18} /> <b>{info.reason}</b>{startsAt > now && <span className="lv-muted small">Starts in {fmtClock((startsAt - now) / 1000)}</span>}</>}
              </div>
            )}
            {onExit && <button className="lv-btn ghost" onClick={onExit}>{exitLabel}</button>}
          </div>
        </div>
        {toast && <div className="lv-toast" role="status">{toast}</div>}
      </Shell>
    );
  }

  /* ---------- in the lesson ---------- */
  const me = room?.localParticipant;
  const stageTitle = stage.mode === "screen" ? "Shared screen" : stage.mode === "note" ? (curNote ? `${curNote.name} — page ${stage.page || 1}${pages[stage.noteId] ? ` of ${pages[stage.noteId]}` : ""}` : "Notes")
    : stage.mode === "board" ? `Whiteboard ${stage.board || 1}` : "Teacher";
  return (
    <Shell>
      <header className="lv-top">
        <div className="lv-top-title">
          <span className="lv-live"><span className="lv-dot" /> LIVE</span>
          <b title={info.room.title}>{info.room.title}</b>
          <span className="lv-muted lv-hide-sm"><Clock size={13} /> {fmtClock(elapsed)}</span>
          {locked && <span className="lv-tag"><Lock size={12} /> Locked</span>}
        </div>
        <div className="lv-top-tools">
          <QualityIcon q={quality} />
          <span className="lv-tag"><Users size={13} /> {people.length}</span>
          {!isHost && <button className={`lv-chipbtn${saver ? " on" : ""}`} onClick={() => setSaver(!saver)} title="Data saver: no cameras, lighter screen share"><Feather size={14} /> <span className="lv-hide-sm">Data saver</span></button>}
          {isHost
            ? <button className="lv-btn danger" disabled={busy} onClick={endLesson}><PhoneOff size={16} /> <span className="lv-hide-sm">End lesson</span></button>
            : <button className="lv-btn" onClick={leave}><LogOut size={16} /> <span className="lv-hide-sm">Leave</span></button>}
        </div>
      </header>
      {reconnecting && <div className="lv-banner">Connection lost — reconnecting…</div>}
      {needAudio && <button className="lv-banner action" onClick={async () => { try { await room.startAudio(); setNeedAudio(false); } catch { /* ignore */ } }}><Volume2 size={16} /> Tap here to turn on the sound</button>}

      <div className="lv-body">
        <main className="lv-main">
          <div className="lv-stage-head">
            <span>{stageTitle}</span>
            {isHost && (
              <div className="lv-seg" role="tablist" aria-label="What students see">
                <button className={stage.mode === "cam" ? "on" : ""} onClick={() => setStageAll({ ...stage, mode: "cam" })}><Video size={14} /> Camera</button>
                <button className={stage.mode === "screen" ? "on" : ""} disabled={!me?.isScreenShareEnabled} onClick={() => setStageAll({ ...stage, mode: "screen" })}><MonitorUp size={14} /> Screen</button>
                <button className={stage.mode === "board" ? "on" : ""} onClick={() => setStageAll({ ...stage, mode: "board", board: stage.board || 1 })}><PenTool size={14} /> Board</button>
                <button className={stage.mode === "note" ? "on" : ""} disabled={!notes.length} onClick={() => setStageAll({ ...stage, mode: "note", noteId: stage.noteId || notes.find((n) => n.kind !== "file")?.id || notes[0]?.id, page: stage.page || 1 })}><FileText size={14} /> Notes</button>
              </div>
            )}
          </div>
          <div className={`lv-stage mode-${stage.mode}`}>
            {stage.mode === "screen" && (screenPub ? <VideoTrack pub={screenPub} contain /> : <div className="lv-empty-stage"><MonitorUp size={36} /><p>{isHost ? "Click Share screen below." : "The teacher will share their screen here."}</p></div>)}
            {stage.mode === "cam" && (hostCam ? <VideoTrack pub={hostCam} contain mirror={host?.isLocal} /> : <div className="lv-empty-stage"><Avatar name={host?.name || info.room.ownerName} big /><p>{host ? (host.mic?.track && !host.mic.isMuted ? "Camera off — listening" : "Camera off") : "Waiting for the teacher…"}</p></div>)}
            {stage.mode === "board" && <div className="lv-board-wrap"><Whiteboard strokes={curStrokes} canDraw={canDraw} color={pen.color} width={pen.width} eraser={pen.eraser} onDraw={onDraw} background="#ffffff" aspect="16 / 9" label={`Whiteboard ${stage.board || 1}`} /></div>}
            {stage.mode === "note" && <NotesStage api={api} note={curNote} page={stage.page || 1} strokes={curStrokes} canDraw={canDraw} pen={pen} onDraw={onDraw} onPages={(n) => curNote && setPages((p) => ({ ...p, [curNote.id]: n }))} onDownload={curNote ? () => download(curNote) : null} />}
            {stage.mode !== "cam" && hostCam && <div className="lv-pip"><VideoTrack pub={hostCam} mirror={host?.isLocal} /><span>{host?.name}</span></div>}
            <div className="lv-reacts" aria-hidden="true">{reactions.map((r) => <span key={r.id} style={{ left: `${r.x}%` }}>{r.e}<small>{r.n}</small></span>)}</div>
          </div>
          {(stage.mode === "board" || stage.mode === "note") && (canDraw || isHost) && (
            <div className="lv-pens">
              {canDraw && PEN_COLORS.map((c) => <button key={c} className={`lv-swatch${pen.color === c && !pen.eraser ? " on" : ""}`} style={{ background: c }} aria-label={`Pen ${c}`} onClick={() => setPen((p) => ({ ...p, color: c, eraser: false }))} />)}
              {canDraw && [2, 4, 8].map((w) => <button key={w} className={`lv-width${pen.width === w ? " on" : ""}`} onClick={() => setPen((p) => ({ ...p, width: w }))} aria-label={`Width ${w}`}><span style={{ width: w + 2, height: w + 2 }} /></button>)}
              {canDraw && <button className={`lv-tool${pen.eraser ? " on" : ""}`} onClick={() => setPen((p) => ({ ...p, eraser: !p.eraser }))}><Eraser size={15} /> Eraser</button>}
              {canDraw && <button className="lv-tool" onClick={undo}><Undo2 size={15} /> Undo</button>}
              {isHost && <button className="lv-tool" onClick={clearBoard}><Trash2 size={15} /> Clear</button>}
              {isHost && stage.mode === "board" && (
                <span className="lv-pages">
                  <button className="lv-tool" disabled={(stage.board || 1) <= 1} onClick={() => setStageAll({ ...stage, board: (stage.board || 1) - 1 })}><ChevronLeft size={15} /></button>
                  <span>{stage.board || 1} / {boardCount}</span>
                  <button className="lv-tool" disabled={(stage.board || 1) >= boardCount} onClick={() => setStageAll({ ...stage, board: (stage.board || 1) + 1 })}><ChevronRight size={15} /></button>
                  <button className="lv-tool" onClick={addBoard}><Plus size={15} /> New board</button>
                </span>
              )}
              {isHost && stage.mode === "note" && curNote && (
                <span className="lv-pages">
                  <button className="lv-tool" disabled={(stage.page || 1) <= 1} onClick={() => setStageAll({ ...stage, page: (stage.page || 1) - 1 })}><ChevronLeft size={15} /> Prev</button>
                  <span>{stage.page || 1} / {pages[curNote.id] || "…"}</span>
                  <button className="lv-tool" disabled={(stage.page || 1) >= (pages[curNote.id] || 1)} onClick={() => setStageAll({ ...stage, page: (stage.page || 1) + 1 })}>Next <ChevronRight size={15} /></button>
                </span>
              )}
              {isHost && <label className="lv-check small"><input type="checkbox" checked={drawOn} onChange={(e) => setDrawAll(e.target.checked)} /> Students can draw</label>}
            </div>
          )}
          {speakers.length > 0 && (
            <div className="lv-strip">{speakers.map((x) => <div key={x.identity} className={`lv-tile${x.speaking ? " speaking" : ""}`}><VideoTrack pub={x.cam} mirror={x.isLocal} /><span>{x.name}</span></div>)}</div>
          )}
          <Audio people={people} />
        </main>

        <aside className="lv-side">
          <div className="lv-side-tabs" role="tablist">
            <button className={side === "chat" ? "on" : ""} onClick={() => setSide("chat")}><MessageSquare size={15} /> Chat{unread > 0 && <i>{unread}</i>}</button>
            <button className={side === "qa" ? "on" : ""} onClick={() => setSide("qa")}><MicVocal size={15} /> Q&A</button>
            <button className={side === "people" ? "on" : ""} onClick={() => setSide("people")}><Users size={15} /> People{isHost && handList.length > 0 && <i>{handList.length}</i>}</button>
            <button className={side === "notes" ? "on" : ""} onClick={() => setSide("notes")}><Layers size={15} /> Notes</button>
            <button className={side === "polls" ? "on" : ""} onClick={() => setSide("polls")}><BarChart3 size={15} /> Polls</button>
          </div>

          {(side === "chat" || side === "qa") && (
            <div className="lv-chat">
              {pinnedMsg && <div className="lv-pinned"><Pin size={13} /> <b>{pinnedMsg.n}:</b> {pinnedMsg.text}{isHost && <button aria-label="Unpin" onClick={() => pin(null)}><PinOff size={13} /></button>}</div>}
              {isHost && <label className="lv-check small"><input type="checkbox" checked={chatOn} onChange={(e) => setChatAll(e.target.checked)} /> Students can chat</label>}
              <ChatList items={shownChat} canPin={isHost} onPin={pin} empty={side === "qa" ? "No questions yet. Students can tick “Ask as a question”." : "Say hello 👋"} />
              {!isObserver && (
                <form className="lv-compose" onSubmit={sendChat}>
                  <input value={chatText} onChange={(e) => setChatText(e.target.value)} maxLength={1000} placeholder={chatOn || isHost ? "Type a message" : "The teacher paused the chat"} disabled={!chatOn && !isHost} aria-label="Message" />
                  <button type="submit" className="lv-round sm" aria-label="Send" disabled={!chatText.trim() || (!chatOn && !isHost)}><Send size={15} /></button>
                  {!isHost && <label className="lv-check small"><input type="checkbox" checked={asQuestion} onChange={(e) => setAsQuestion(e.target.checked)} /> Ask as a question</label>}
                </form>
              )}
            </div>
          )}

          {side === "people" && (
            <div className="lv-people">
              {isHost && (
                <div className="lv-row wrap">
                  <button className="lv-tool" onClick={muteAll}><VolumeX size={15} /> Mute all</button>
                  <button className="lv-tool" onClick={toggleLock}>{locked ? <Unlock size={15} /> : <Lock size={15} />} {locked ? "Unlock" : "Lock lesson"}</button>
                </div>
              )}
              {isHost && handList.length > 0 && (
                <div className="lv-hands">
                  <b><Hand size={14} /> Hands up ({handList.length})</b>
                  {handList.map(([id, h], i) => (
                    <div key={id} className="lv-person"><span>{i + 1}. {h.name}</span><span className="lv-row"><button className="lv-tool" onClick={() => allowSpeak(id, true)}><Mic size={14} /> Let speak</button><button className="lv-tool" onClick={() => lowerHand(id)}><X size={14} /></button></span></div>
                  ))}
                </div>
              )}
              {people.map((x) => (
                <div key={x.identity} className={`lv-person${x.speaking ? " speaking" : ""}`}>
                  <span className="lv-row"><Avatar name={x.name} /> <span><b>{x.name}</b><small>{roleText[x.role] || "Student"}{hands[x.identity] ? " · ✋" : ""}{x.canPublish && x.role !== "host" ? " · may speak" : ""}</small></span></span>
                  <span className="lv-row">
                    {x.mic && x.mic.track && !x.mic.isMuted ? <Mic size={14} /> : <MicOff size={14} className="lv-dim" />}
                    {isHost && !x.isLocal && x.role !== "host" && (
                      <>
                        {x.canPublish ? <button className="lv-tool" onClick={() => allowSpeak(x.identity, false)} title="End turn to speak"><MicOff size={14} /></button>
                          : <button className="lv-tool" onClick={() => allowSpeak(x.identity, true)} title="Let speak"><Mic size={14} /></button>}
                        {x.mic && x.mic.track && !x.mic.isMuted && <button className="lv-tool" title="Mute" onClick={() => moderate("mute", x.identity, { trackSid: x.mic.trackSid })}><VolumeX size={14} /></button>}
                        <button className="lv-tool" title="Remove" onClick={() => removeP(x)}><UserX size={14} /></button>
                      </>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}

          {side === "notes" && (
            <div className="lv-notes">
              {!notes.length && <p className="lv-muted small">{isHost ? "Add notes to the classroom before the lesson (PDF or pictures present best)." : "No notes for this class yet."}</p>}
              {notes.map((n) => (
                <div key={n.id} className={`lv-person${stage.mode === "note" && stage.noteId === n.id ? " speaking" : ""}`}>
                  <span className="lv-row"><FileText size={16} /> <span><b>{n.name}</b><small>{n.kind.toUpperCase()} · {fmtSize(n.size)}</small></span></span>
                  <span className="lv-row">
                    {isHost && n.kind !== "file" && <button className="lv-tool" onClick={() => setStageAll({ mode: "note", noteId: n.id, page: 1, board: stage.board })}><Presentation size={14} /> Present</button>}
                    {(isHost || n.downloadable) && <button className="lv-tool" onClick={() => download(n)} aria-label="Download"><Download size={14} /></button>}
                  </span>
                </div>
              ))}
            </div>
          )}

          {side === "polls" && <Polls isHost={isHost} polls={polls} myVotes={myVotes} setPolls={setPolls} send={send} onVote={(p, i) => { setMyVotes((v) => ({ ...v, [p.id]: i })); send({ t: "vote", id: p.id, choice: i }, hostIds()); }} observer={isObserver} />}
        </aside>
      </div>

      <footer className="lv-bar">
        {(isHost || canSpeak) && (
          <>
            <button className={`lv-round${me?.isMicrophoneEnabled ? "" : " off"}`} onClick={toggleMic} aria-label="Microphone" title="Microphone">{me?.isMicrophoneEnabled ? <Mic size={19} /> : <MicOff size={19} />}</button>
            {(isHost || info.room.settings?.studentCams) && <button className={`lv-round${me?.isCameraEnabled ? "" : " off"}`} onClick={toggleCam} aria-label="Camera" title="Camera">{me?.isCameraEnabled ? <Video size={19} /> : <VideoOff size={19} />}</button>}
          </>
        )}
        {isHost && canShareScreen && <button className={`lv-round wide${me?.isScreenShareEnabled ? " live" : ""}`} onClick={toggleShare}>{me?.isScreenShareEnabled ? <MonitorX size={19} /> : <MonitorUp size={19} />}<span>{me?.isScreenShareEnabled ? "Stop sharing" : "Share screen"}</span></button>}
        {!isHost && !isObserver && <button className={`lv-round wide${myHand ? " live" : ""}`} onClick={raiseHand}><Hand size={19} /><span>{myHand ? "Lower hand" : "Raise hand"}</span></button>}
        {!isObserver && <ReactMenu onPick={react} />}
        {!isHost && <button className={`lv-round${saver ? " live" : ""}`} onClick={() => setSaver(!saver)} title="Data saver" aria-label="Data saver"><Gauge size={19} /></button>}
        <button className="lv-round" onClick={leave} title={isHost ? "Leave (lesson continues)" : "Leave"} aria-label="Leave"><LogOut size={19} /></button>
      </footer>
      {toast && <div className="lv-toast" role="status">{toast}</div>}
    </Shell>
  );
}

/* ---------------- small parts ---------------- */
function Shell({ children }) { return <div className="lv-root"><LiveStyles />{children}</div>; }

function VideoTrack({ pub, contain, mirror }) {
  const ref = useRef(null);
  const track = pub?.track;
  useEffect(() => {
    const el = ref.current;
    if (!track || !el) return undefined;
    track.attach(el);
    return () => { try { track.detach(el); } catch { /* ignore */ } };
  }, [track]);
  return <video ref={ref} className={`lv-video${contain ? " contain" : ""}${mirror ? " mirror" : ""}`} autoPlay playsInline muted />;
}

function Audio({ people }) {
  const tracks = [];
  for (const x of people) {
    if (x.isLocal) continue;
    for (const pub of x.p.trackPublications.values()) if (pub.kind === Track.Kind.Audio && pub.track) tracks.push(pub.track);
  }
  return <div style={{ display: "none" }}>{tracks.map((t) => <AudioEl key={t.sid} track={t} />)}</div>;
}
function AudioEl({ track }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (!el) return undefined; track.attach(el); return () => { try { track.detach(el); } catch { /* ignore */ } }; }, [track]);
  return <audio ref={ref} autoPlay />;
}

function Preview({ cam }) {
  const ref = useRef(null);
  const [denied, setErr] = useState("");
  const unsupported = typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia;
  const err = unsupported ? "This browser cannot open a camera." : denied;
  useEffect(() => {
    let stream = null; let alive = true;
    if (!cam || unsupported) return undefined;
    navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 360 }, audio: false })
      .then((s) => { if (!alive) { s.getTracks().forEach((t) => t.stop()); return; } stream = s; if (ref.current) ref.current.srcObject = s; setErr(""); })
      .catch(() => setErr("Allow the camera in your browser to show your face. You can still teach with voice and screen."));
    return () => { alive = false; if (stream) stream.getTracks().forEach((t) => t.stop()); };
  }, [cam, unsupported]);
  return (
    <div className="lv-preview">
      {cam && !err ? <video ref={ref} autoPlay playsInline muted className="lv-video mirror" /> : <div className="lv-empty-stage"><VideoOff size={30} /><p>{err || "Camera off"}</p></div>}
    </div>
  );
}

function Avatar({ name = "", big }) {
  const ini = String(name).replace(/\(you\)/, "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
  return <span className={`lv-avatar${big ? " big" : ""}`}>{ini}</span>;
}

function QualityIcon({ q }) {
  const map = { excellent: ["Excellent connection", "#34d399"], good: ["Good connection", "#a3e635"], poor: ["Weak connection", "#fbbf24"], lost: ["Connection lost", "#f87171"] };
  const [label, color] = map[q] || ["Checking connection", "#9ca3af"];
  return <span className="lv-tag" title={label} aria-label={label}>{q === "lost" ? <WifiOff size={13} color={color} /> : q === "poor" ? <Signal size={13} color={color} /> : <Wifi size={13} color={color} />}</span>;
}

function ChatList({ items, canPin, onPin, empty }) {
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [items.length]);
  if (!items.length) return <div className="lv-chat-list"><p className="lv-muted small" style={{ textAlign: "center", marginTop: 24 }}>{empty}</p></div>;
  return (
    <div className="lv-chat-list">
      {items.map((m) => (
        <div key={m.id} className={`lv-msg${m.mine ? " mine" : ""}${m.host ? " host" : ""}`}>
          <div className="lv-msg-head"><b>{m.n}</b>{m.q && <span className="lv-q">Question</span>}{canPin && <button aria-label="Pin" onClick={() => onPin(m.id)}><Pin size={12} /></button>}</div>
          <div className="lv-msg-text">{m.text}</div>
        </div>
      ))}
      <div ref={end} />
    </div>
  );
}

function ReactMenu({ onPick }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="lv-react-wrap">
      <button className={`lv-round${open ? " live" : ""}`} onClick={() => setOpen(!open)} aria-label="Reactions" title="Reactions"><Smile size={19} /></button>
      {open && <span className="lv-react-menu">{REACTIONS.map((e) => <button key={e} onClick={() => { onPick(e); setOpen(false); }}>{e}</button>)}</span>}
    </span>
  );
}

function Polls({ isHost, polls, myVotes, setPolls, send, onVote, observer }) {
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const [correct, setCorrect] = useState(null);
  const create = (e) => {
    e.preventDefault();
    const options = opts.map((o) => o.trim()).filter(Boolean);
    if (!q.trim() || options.length < 2) return;
    const poll = { id: uid(), q: q.trim().slice(0, 300), options: options.slice(0, 8), correct: correct != null && correct < options.length ? correct : null, open: true, votes: options.map(() => 0), reveal: false };
    setPolls((ps) => [...ps, poll]);
    send({ t: "poll", poll: { ...poll, correct: null } }); // the answer is only shown when the poll closes
    setQ(""); setOpts(["", ""]); setCorrect(null);
  };
  const close = (p) => { const upd = { ...p, open: false, reveal: true }; setPolls((ps) => ps.map((x) => (x.id === p.id ? upd : x))); send({ t: "poll", poll: { id: p.id, open: false, reveal: true, votes: p.votes, correct: p.correct } }); };
  return (
    <div className="lv-polls">
      {isHost && (
        <form className="lv-pollform" onSubmit={create}>
          <b>New poll or quick quiz</b>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Question, e.g. Which gas turns limewater milky?" maxLength={300} aria-label="Question" />
          {opts.map((o, i) => (
            <div key={i} className="lv-row">
              <input value={o} onChange={(e) => setOpts((a) => a.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Option ${String.fromCharCode(65 + i)}`} maxLength={120} aria-label={`Option ${i + 1}`} />
              <label className="lv-check small" title="Mark as the correct answer (quiz)"><input type="radio" name="lv-correct" checked={correct === i} onChange={() => setCorrect(i)} /> correct</label>
            </div>
          ))}
          <div className="lv-row">
            {opts.length < 8 && <button type="button" className="lv-tool" onClick={() => setOpts((a) => [...a, ""])}><Plus size={14} /> Option</button>}
            {correct != null && <button type="button" className="lv-tool" onClick={() => setCorrect(null)}>No correct answer (poll)</button>}
            <button type="submit" className="lv-btn primary" disabled={!q.trim() || opts.filter((o) => o.trim()).length < 2}>Ask now</button>
          </div>
        </form>
      )}
      {!polls.length && !isHost && <p className="lv-muted small">No polls yet.</p>}
      {[...polls].reverse().map((p) => {
        const total = (p.votes || []).reduce((s, v) => s + v, 0);
        const mine = myVotes[p.id];
        const showResults = isHost || mine != null || !p.open;
        return (
          <div key={p.id} className="lv-poll">
            <div className="lv-row spread"><b>{p.q}</b><span className="lv-tag">{p.open ? "Open" : "Closed"} · {total} vote{total === 1 ? "" : "s"}</span></div>
            {p.options.map((o, i) => {
              const v = (p.votes || [])[i] || 0; const pct = total ? Math.round((v / total) * 100) : 0;
              const right = !p.open && p.correct === i;
              return (
                <button key={i} className={`lv-opt${mine === i ? " mine" : ""}${right ? " right" : ""}`} disabled={isHost || observer || !p.open || mine != null} onClick={() => onVote(p, i)}>
                  {showResults && <span className="lv-opt-bar" style={{ width: `${pct}%` }} />}
                  <span className="lv-opt-text">{String.fromCharCode(65 + i)}. {o}{right ? " ✓" : ""}</span>
                  {showResults && <span className="lv-opt-pct">{pct}%</span>}
                </button>
              );
            })}
            {isHost && p.open && <button className="lv-tool" onClick={() => close(p)}><CheckCircle2 size={14} /> Close{p.correct != null ? " and show the answer" : ""}</button>}
          </div>
        );
      })}
    </div>
  );
}

const CSS = `
.lv-root { position: fixed; top: var(--navbar-h, 0px); left: 0; right: 0; bottom: 0; z-index: 40; background: #0e1117; color: #e7e9ee; display: flex; flex-direction: column; font-size: 14px; }
.lv-root * { box-sizing: border-box; }
.lv-muted { color: #9aa3b2; } .small { font-size: 12.5px; }
.lv-center { margin: auto; display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; padding: 24px; max-width: 560px; }
.lv-center h2 { margin: 6px 0 0; font-size: 22px; }
.lv-row { display: flex; align-items: center; gap: 8px; } .lv-row.wrap { flex-wrap: wrap; } .lv-row.spread { justify-content: space-between; }
.lv-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 38px; padding: 0 14px; border-radius: 10px; border: 1px solid #2b3240; background: #1b2029; color: #e7e9ee; font: inherit; font-weight: 600; cursor: pointer; }
.lv-btn:hover:not(:disabled) { background: #232a35; } .lv-btn:disabled { opacity: .5; cursor: not-allowed; }
.lv-btn.primary { background: #8B1E2D; border-color: #8B1E2D; color: #fff; } .lv-btn.primary:hover:not(:disabled) { background: #a3283a; }
.lv-btn.danger { background: #b91c1c; border-color: #b91c1c; color: #fff; } .lv-btn.ghost { background: transparent; }
.lv-btn.big { height: 48px; font-size: 16px; width: 100%; }
.lv-spin { animation: lvspin 1s linear infinite; } @keyframes lvspin { to { transform: rotate(360deg); } }
.lv-lobby { flex: 1; overflow: auto; display: flex; align-items: center; justify-content: center; padding: 20px; }
.lv-lobby-card { width: 100%; max-width: 560px; background: #151a22; border: 1px solid #252c38; border-radius: 16px; padding: 24px; display: flex; flex-direction: column; gap: 14px; }
.lv-lobby-card h1 { margin: 0; font-size: 24px; line-height: 1.2; }
.lv-chip { align-self: flex-start; color: #fff; font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 999px; }
.lv-preview { aspect-ratio: 16 / 9; background: #0b0d12; border-radius: 12px; overflow: hidden; border: 1px solid #252c38; }
.lv-check { display: flex; align-items: center; gap: 6px; cursor: pointer; line-height: 1.35; } .lv-check input { accent-color: #8B1E2D; }
.lv-waiting { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 18px; border-radius: 12px; background: #1b2029; text-align: center; }
.lv-pulse { width: 14px; height: 14px; border-radius: 50%; background: #34d399; animation: lvpulse 1.4s ease-in-out infinite; }
@keyframes lvpulse { 0%,100% { opacity: .35; transform: scale(.85); } 50% { opacity: 1; transform: scale(1.1); } }
.lv-note { padding: 10px 12px; border-radius: 10px; background: #1f2937; font-size: 13.5px; } .lv-note.bad { background: #3b1219; color: #fecaca; }
.lv-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 14px; border-bottom: 1px solid #1f2530; background: #11151c; }
.lv-top-title { display: flex; align-items: center; gap: 10px; min-width: 0; } .lv-top-title b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 40vw; }
.lv-top-tools { display: flex; align-items: center; gap: 8px; }
.lv-live { display: inline-flex; align-items: center; gap: 6px; background: #b91c1c; color: #fff; font-weight: 800; font-size: 11px; letter-spacing: .06em; padding: 3px 8px; border-radius: 6px; }
.lv-dot { width: 7px; height: 7px; border-radius: 50%; background: #fff; animation: lvpulse 1.4s infinite; }
.lv-tag { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 999px; background: #1b2029; font-size: 12px; color: #c9cfda; white-space: nowrap; }
.lv-chipbtn { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 999px; border: 1px solid #2b3240; background: transparent; color: #c9cfda; font: inherit; font-size: 12.5px; cursor: pointer; }
.lv-chipbtn.on { background: #064e3b; border-color: #065f46; color: #a7f3d0; }
.lv-banner { padding: 8px 14px; background: #78350f; color: #fde68a; text-align: center; font-size: 13px; border: 0; font: inherit; }
.lv-banner.action { background: #1e3a8a; color: #dbeafe; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; }
.lv-body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 340px; }
.lv-main { min-width: 0; min-height: 0; display: flex; flex-direction: column; padding: 10px; gap: 8px; }
.lv-stage-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #c9cfda; font-size: 13px; flex-wrap: wrap; }
.lv-seg { display: inline-flex; background: #151a22; border: 1px solid #252c38; border-radius: 10px; padding: 2px; }
.lv-seg button { display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent; color: #c9cfda; font: inherit; font-size: 12.5px; padding: 6px 10px; border-radius: 8px; cursor: pointer; }
.lv-seg button.on { background: #8B1E2D; color: #fff; } .lv-seg button:disabled { opacity: .4; cursor: not-allowed; }
.lv-stage { position: relative; flex: 1; min-height: 200px; background: #07090d; border-radius: 12px; overflow: hidden; display: flex; align-items: center; justify-content: center; }
.lv-video { width: 100%; height: 100%; object-fit: cover; background: #000; display: block; } .lv-video.contain { object-fit: contain; } .lv-video.mirror { transform: scaleX(-1); }
.lv-empty-stage { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: #9aa3b2; text-align: center; padding: 20px; width: 100%; height: 100%; }
.lv-empty-stage p { margin: 0; max-width: 420px; }
.lv-pip { position: absolute; right: 12px; bottom: 12px; width: min(28%, 240px); aspect-ratio: 16 / 9; border-radius: 10px; overflow: hidden; border: 1px solid #2b3240; background: #000; box-shadow: 0 6px 20px rgba(0,0,0,.5); }
.lv-pip span, .lv-tile span { position: absolute; left: 6px; bottom: 5px; font-size: 11px; background: rgba(0,0,0,.6); padding: 1px 6px; border-radius: 6px; }
.lv-board-wrap { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; padding: 8px; }
.lv-board { position: relative; width: 100%; max-height: 100%; border-radius: 8px; overflow: hidden; }
.lv-board-wrap .lv-board { width: min(100%, calc((100vh - var(--navbar-h, 0px) - 230px) * 16 / 9)); }
.lv-board canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.lv-note-outer { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; padding: 4px; }
.lv-note-page { position: relative; background: #fff; box-shadow: 0 4px 24px rgba(0,0,0,.5); }
.lv-note-page img { width: 100%; height: 100%; object-fit: contain; display: block; user-select: none; }
.lv-note-ink { position: absolute; inset: 0; } .lv-note-ink .lv-board { height: 100%; border-radius: 0; }
.lv-pens { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 6px 8px; background: #151a22; border: 1px solid #252c38; border-radius: 10px; }
.lv-swatch { width: 22px; height: 22px; border-radius: 50%; border: 2px solid #2b3240; cursor: pointer; } .lv-swatch.on { border-color: #fbbf24; }
.lv-width { width: 28px; height: 28px; border-radius: 8px; border: 1px solid #2b3240; background: transparent; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.lv-width span { background: #e7e9ee; border-radius: 50%; display: block; } .lv-width.on { border-color: #fbbf24; }
.lv-tool { display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 9px; border-radius: 8px; border: 1px solid #2b3240; background: #1b2029; color: #e7e9ee; font: inherit; font-size: 12.5px; cursor: pointer; white-space: nowrap; }
.lv-tool:hover:not(:disabled) { background: #232a35; } .lv-tool:disabled { opacity: .4; cursor: not-allowed; } .lv-tool.on { background: #8B1E2D; border-color: #8B1E2D; }
.lv-pages { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; }
.lv-strip { display: flex; gap: 8px; overflow-x: auto; }
.lv-tile { position: relative; flex: 0 0 180px; aspect-ratio: 16 / 9; border-radius: 10px; overflow: hidden; border: 1px solid #252c38; background: #000; }
.lv-tile.speaking { border-color: #34d399; box-shadow: 0 0 0 1px #34d399; }
.lv-reacts { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.lv-reacts span { position: absolute; bottom: 10px; font-size: 32px; animation: lvfloat 3.2s ease-out forwards; display: flex; flex-direction: column; align-items: center; }
.lv-reacts small { font-size: 10px; background: rgba(0,0,0,.6); color: #fff; padding: 0 5px; border-radius: 5px; }
@keyframes lvfloat { 0% { transform: translateY(0); opacity: 0; } 10% { opacity: 1; } 100% { transform: translateY(-260px); opacity: 0; } }
.lv-side { min-height: 0; display: flex; flex-direction: column; border-left: 1px solid #1f2530; background: #11151c; }
.lv-side-tabs { display: grid; grid-template-columns: repeat(5, 1fr); border-bottom: 1px solid #1f2530; }
.lv-side-tabs button { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 2px; border: 0; background: transparent; color: #9aa3b2; font: inherit; font-size: 11px; cursor: pointer; }
.lv-side-tabs button.on { color: #fff; box-shadow: inset 0 -2px 0 #e11d48; }
.lv-side-tabs i { position: absolute; top: 3px; right: 10px; font-style: normal; background: #e11d48; color: #fff; font-size: 10px; min-width: 16px; height: 16px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; padding: 0 4px; }
.lv-chat, .lv-people, .lv-notes, .lv-polls { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; padding: 10px; overflow: auto; }
.lv-chat { overflow: hidden; }
.lv-chat-list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
.lv-msg { background: #1b2029; border-radius: 10px; padding: 6px 9px; max-width: 92%; align-self: flex-start; }
.lv-msg.mine { align-self: flex-end; background: #3b1219; } .lv-msg.host .lv-msg-head b { color: #fca5a5; }
.lv-msg-head { display: flex; align-items: center; gap: 6px; font-size: 12px; } .lv-msg-head button { margin-left: auto; background: none; border: 0; color: #9aa3b2; cursor: pointer; padding: 0; }
.lv-msg-text { white-space: pre-wrap; word-break: break-word; line-height: 1.4; }
.lv-q { font-size: 10px; font-weight: 700; color: #1e3a8a; background: #bfdbfe; padding: 0 6px; border-radius: 6px; }
.lv-pinned { display: flex; align-items: flex-start; gap: 6px; padding: 8px; border-radius: 10px; background: #1e293b; font-size: 13px; }
.lv-pinned button { margin-left: auto; background: none; border: 0; color: #9aa3b2; cursor: pointer; }
.lv-compose { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.lv-compose input:not([type="checkbox"]), .lv-pollform input:not([type="checkbox"]) { flex: 1; min-width: 0; height: 38px; border-radius: 10px; border: 1px solid #2b3240; background: #0e1117; color: #e7e9ee; padding: 0 10px; font: inherit; }
.lv-compose .lv-check { flex-basis: 100%; color: #9aa3b2; } .lv-check input[type="checkbox"] { width: 15px; height: 15px; margin: 0; flex: none; }
.lv-round { position: relative; width: 46px; height: 46px; border-radius: 50%; border: 1px solid #2b3240; background: #1b2029; color: #e7e9ee; display: inline-flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; font: inherit; }
.lv-round:hover:not(:disabled) { background: #232a35; } .lv-round.off { background: #3b1219; border-color: #7f1d1d; color: #fecaca; } .lv-round.live { background: #8B1E2D; border-color: #8B1E2D; color: #fff; }
.lv-round.wide { width: auto; border-radius: 23px; padding: 0 16px; font-weight: 600; } .lv-round.sm { width: 38px; height: 38px; } .lv-round:disabled { opacity: .45; }
.lv-bar { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 10px; padding: 10px; border-top: 1px solid #1f2530; background: #11151c; }
.lv-react-wrap { position: relative; } .lv-react-menu { position: absolute; bottom: 54px; left: 50%; transform: translateX(-50%); display: flex; gap: 4px; padding: 6px; background: #1b2029; border: 1px solid #2b3240; border-radius: 12px; }
.lv-react-menu button { font-size: 22px; background: none; border: 0; cursor: pointer; padding: 2px 4px; border-radius: 8px; } .lv-react-menu button:hover { background: #232a35; }
.lv-person { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px; border-radius: 10px; background: #151a22; }
.lv-person.speaking { box-shadow: inset 0 0 0 1px #34d399; } .lv-person small { display: block; color: #9aa3b2; font-size: 11.5px; } .lv-person b { font-weight: 600; }
.lv-hands { display: flex; flex-direction: column; gap: 6px; padding: 8px; border-radius: 10px; background: #2a2210; }
.lv-avatar { width: 30px; height: 30px; border-radius: 50%; background: #8B1E2D; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 700; font-size: 12px; flex: 0 0 auto; }
.lv-avatar.big { width: 96px; height: 96px; font-size: 34px; }
.lv-dim { opacity: .45; }
.lv-pollform { display: flex; flex-direction: column; gap: 6px; padding: 10px; background: #151a22; border-radius: 10px; }
.lv-poll { display: flex; flex-direction: column; gap: 6px; padding: 10px; background: #151a22; border-radius: 10px; }
.lv-opt { position: relative; overflow: hidden; display: flex; justify-content: space-between; align-items: center; gap: 8px; text-align: left; padding: 8px 10px; border-radius: 8px; border: 1px solid #2b3240; background: #1b2029; color: #e7e9ee; font: inherit; cursor: pointer; }
.lv-opt:disabled { cursor: default; } .lv-opt.mine { border-color: #fbbf24; } .lv-opt.right { border-color: #34d399; }
.lv-opt-bar { position: absolute; left: 0; top: 0; bottom: 0; background: rgba(139,30,45,.45); transition: width .4s; }
.lv-opt-text, .lv-opt-pct { position: relative; } .lv-opt-pct { font-weight: 700; }
.lv-toast { position: fixed; left: 50%; bottom: 84px; transform: translateX(-50%); z-index: 60; background: #f8fafc; color: #0f172a; padding: 10px 14px; border-radius: 10px; font-weight: 600; box-shadow: 0 8px 24px rgba(0,0,0,.4); max-width: 90vw; }
@media (max-width: 900px) {
  .lv-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1.25fr) minmax(0, 1fr); }
  .lv-side { border-left: 0; border-top: 1px solid #1f2530; }
  .lv-hide-sm { display: none; }
  .lv-stage { min-height: 160px; }
  .lv-round { width: 42px; height: 42px; } .lv-round.wide span { display: none; } .lv-round.wide { width: 42px; padding: 0; border-radius: 50%; }
  .lv-tile { flex-basis: 130px; }
}
`;
function LiveStyles() { return <style>{CSS}</style>; }
