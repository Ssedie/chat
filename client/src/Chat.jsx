import { useState, useEffect, useRef, useCallback } from "react";
import SockJS from "sockjs-client";
import { Client } from "@stomp/stompjs";

// ─── Sky Cycle: sunrise → day → sunset → midnight ───────────────────────────
const SKY_PHASES = [
  {
    name: "dawn",
    bg: "linear-gradient(180deg, #0d0d2b 0%, #1a1040 20%, #6b2d6b 50%, #e8733a 75%, #f7c67f 100%)",
  },
  {
    name: "sunrise",
    bg: "linear-gradient(180deg, #1a2a6c 0%, #b21f1f 40%, #fdbb2d 100%)",
  },
  {
    name: "morning",
    bg: "linear-gradient(180deg, #2980b9 0%, #6dd5fa 50%, #ffffff 100%)",
  },
  { name: "noon", bg: "linear-gradient(180deg, #0575e6 0%, #021b79 100%)" },
  {
    name: "afternoon",
    bg: "linear-gradient(180deg, #004e92 0%, #000428 30%, #f7971e 80%, #ffd200 100%)",
  },
  {
    name: "sunset",
    bg: "linear-gradient(180deg, #0f0c29 0%, #302b63 30%, #24243e 50%, #ee0979 75%, #ff6a00 100%)",
  },
  {
    name: "dusk",
    bg: "linear-gradient(180deg, #0f2027 0%, #203a43 50%, #2c5364 100%)",
  },
  {
    name: "midnight",
    bg: "linear-gradient(180deg, #000000 0%, #020111 50%, #0a0a2e 100%)",
  },
];

// ─── Cloud SVG shapes ────────────────────────────────────────────────────────
const CloudShape = ({ style, opacity = 0.7, scale = 1 }) => (
  <svg
    viewBox="0 0 200 80"
    style={{
      ...style,
      opacity,
      transform: `scale(${scale})`,
      transformOrigin: "center",
    }}
    aria-hidden="true"
  >
    <ellipse cx="100" cy="55" rx="80" ry="25" fill="white" />
    <ellipse cx="70" cy="45" rx="45" ry="30" fill="white" />
    <ellipse cx="130" cy="42" rx="40" ry="28" fill="white" />
    <ellipse cx="100" cy="38" rx="35" ry="22" fill="white" />
  </svg>
);

// ─── Airplane SVG ─────────────────────────────────────────────────────────────
const AirplaneSVG = ({ style }) => (
  <svg viewBox="0 0 64 64" style={style} aria-hidden="true">
    <path d="M60 32L8 8l8 24-8 24z" fill="white" opacity="0.95" />
    <path d="M16 32l-8 4 4-4-4-4 8 4z" fill="#cce8ff" />
    <path d="M28 20l-4-8-8 20 12-12z" fill="#cce8ff" opacity="0.7" />
    <path d="M28 44l-4 8-8-20 12 12z" fill="#cce8ff" opacity="0.7" />
  </svg>
);

// ─── Star field for night ────────────────────────────────────────────────────
const Stars = ({ visible }) => {
  const stars = useRef(
    Array.from({ length: 60 }, () => ({
      x: Math.random() * 100,
      y: Math.random() * 60,
      size: Math.random() * 2.5 + 0.5,
      delay: Math.random() * 3,
    })),
  );
  if (!visible) return null;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      {stars.current.map((s, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: `${s.x}%`,
            top: `${s.y}%`,
            width: s.size,
            height: s.size,
            borderRadius: "50%",
            background: "white",
            animation: `twinkle 2s ${s.delay}s ease-in-out infinite alternate`,
          }}
        />
      ))}
    </div>
  );
};

// ─── Inline CSS ──────────────────────────────────────────────────────────────
const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&family=Pacifico&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body { font-family: 'Nunito', sans-serif; }

  @keyframes twinkle {
    from { opacity: 0.2; transform: scale(0.8); }
    to   { opacity: 1;   transform: scale(1.2); }
  }

  @keyframes cloudDrift {
    from { transform: translateX(-120px); }
    to   { transform: translateX(calc(100vw + 120px)); }
  }

  @keyframes planeFly {
    from { transform: translateX(-100px) translateY(0px) rotate(-5deg); opacity: 0; }
    15%  { opacity: 1; }
    85%  { opacity: 1; }
    to   { transform: translateX(calc(100vw + 100px)) translateY(-30px) rotate(-5deg); opacity: 0; }
  }

  @keyframes msgPopIn {
    0%   { opacity: 0; transform: translateY(18px) scale(0.88); }
    60%  { transform: translateY(-4px) scale(1.02); }
    100% { opacity: 1; transform: translateY(0) scale(1); }
  }

  @keyframes msgSlideLeft {
    0%   { opacity: 0; transform: translateX(-28px) scale(0.9); }
    60%  { transform: translateX(4px) scale(1.02); }
    100% { opacity: 1; transform: translateX(0) scale(1); }
  }

  @keyframes msgSlideRight {
    0%   { opacity: 0; transform: translateX(28px) scale(0.9); }
    60%  { transform: translateX(-4px) scale(1.02); }
    100% { opacity: 1; transform: translateX(0) scale(1); }
  }

  @keyframes joinFade {
    from { opacity: 0; transform: translateY(10px) scale(0.95); }
    to   { opacity: 1; transform: translateY(0) scale(1); }
  }

  @keyframes gradientShift {
    0%   { background-position: 0% 50%; }
    50%  { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
  }

  @keyframes pulseGlow {
    0%, 100% { box-shadow: 0 0 0 0 rgba(255,255,255,0.3); }
    50%       { box-shadow: 0 0 0 8px rgba(255,255,255,0); }
  }

  @keyframes sendBounce {
    0%   { transform: scale(1); }
    30%  { transform: scale(0.88) rotate(-8deg); }
    70%  { transform: scale(1.12) rotate(4deg); }
    100% { transform: scale(1) rotate(0deg); }
  }

  @keyframes imgReveal {
    from { opacity: 0; transform: scale(0.85) translateY(12px); }
    to   { opacity: 1; transform: scale(1) translateY(0); }
  }

  @keyframes uploadPulse {
    0%, 100% { border-color: rgba(255,255,255,0.4); }
    50%       { border-color: rgba(255,255,255,0.9); }
  }

  .chat-container {
    position: fixed;
    inset: 0;
    overflow: hidden;
    transition: background 3s ease;
    font-family: 'Nunito', sans-serif;
  }

  .cloud-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }

  .cloud {
    position: absolute;
    animation: cloudDrift linear infinite;
  }

  .plane-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }

  .plane {
    position: absolute;
    width: 56px;
    height: 56px;
    animation: planeFly linear infinite;
  }

  .chat-panel {
  position: relative;
  z-index: 10;
  display: flex;
  flex-direction: column;
  height: 100vh;
  width: 100%;
  max-width: 100%;
  margin: 0;
}

  /* ── Header ── */
  .chat-header {
    padding: 16px 20px 12px;
    display: flex;
    align-items: center;
    gap: 12px;
    background: rgba(255,255,255,0.08);
    backdrop-filter: blur(16px);
    border-bottom: 1px solid rgba(255,255,255,0.15);
  }

  .chat-header h1 {
    font-family: 'Pacifico', cursive;
    font-size: 1.4rem;
    color: white;
    text-shadow: 0 2px 12px rgba(0,0,0,0.4);
    flex: 1;
  }

  .status-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #4ade80;
    box-shadow: 0 0 8px #4ade80;
    animation: pulseGlow 2s ease-in-out infinite;
    flex-shrink: 0;
  }

  .status-dot.off {
    background: #f87171;
    box-shadow: 0 0 8px #f87171;
    animation: none;
  }

  .phase-indicator {
    font-size: 0.7rem;
    color: rgba(255,255,255,0.6);
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  /* ── Messages ── */
  .messages-area {
    flex: 1;
    overflow-y: auto;
    padding: 20px 16px 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    scrollbar-width: thin;
    scrollbar-color: rgba(255,255,255,0.2) transparent;
  }

  .messages-area::-webkit-scrollbar { width: 4px; }
  .messages-area::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 4px; }

  /* ── Individual message ── */
  .msg-row {
    display: flex;
    align-items: flex-end;
    gap: 8px;
  }

  .msg-row.mine  { flex-direction: row-reverse; animation: msgSlideRight 0.38s cubic-bezier(0.34,1.56,0.64,1) forwards; }
  .msg-row.theirs { flex-direction: row; animation: msgSlideLeft 0.38s cubic-bezier(0.34,1.56,0.64,1) forwards; }

  .avatar {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.75rem;
    font-weight: 800;
    color: white;
    flex-shrink: 0;
    text-shadow: 0 1px 3px rgba(0,0,0,0.3);
    box-shadow: 0 2px 8px rgba(0,0,0,0.25);
  }

  .bubble-wrap { display: flex; flex-direction: column; max-width: 68%; }
  .msg-row.mine  .bubble-wrap { align-items: flex-end; }
  .msg-row.theirs .bubble-wrap { align-items: flex-start; }

  .sender-name {
    font-size: 0.7rem;
    font-weight: 700;
    color: rgba(255,255,255,0.65);
    margin-bottom: 3px;
    padding: 0 6px;
    letter-spacing: 0.03em;
  }

  .bubble {
    padding: 10px 14px;
    border-radius: 18px;
    font-size: 0.92rem;
    line-height: 1.5;
    word-break: break-word;
    position: relative;
    max-width: 100%;
    box-shadow: 0 4px 16px rgba(0,0,0,0.2);
  }

  .bubble.mine {
    background: rgba(255,255,255,0.92);
    color: #1a2a4a;
    border-bottom-right-radius: 4px;
  }

  .bubble.theirs {
    background: rgba(30,60,120,0.55);
    backdrop-filter: blur(12px);
    color: white;
    border-bottom-left-radius: 4px;
    border: 1px solid rgba(255,255,255,0.15);
  }

  .bubble img {
    max-width: 100%;
    max-height: 260px;
    border-radius: 10px;
    display: block;
    animation: imgReveal 0.4s ease forwards;
    cursor: zoom-in;
  }

  .msg-time {
    font-size: 0.63rem;
    color: rgba(255,255,255,0.45);
    margin-top: 3px;
    padding: 0 6px;
  }

  /* ── Join system message ── */
  .join-msg {
    align-self: center;
    background: rgba(255,255,255,0.12);
    backdrop-filter: blur(8px);
    color: rgba(255,255,255,0.8);
    font-size: 0.75rem;
    padding: 5px 14px;
    border-radius: 20px;
    border: 1px solid rgba(255,255,255,0.2);
    animation: joinFade 0.5s ease forwards;
    margin: 4px 0;
  }

  /* ── Input bar ── */
  .input-bar {
    padding: 12px 16px 16px;
    background: rgba(255,255,255,0.08);
    backdrop-filter: blur(20px);
    border-top: 1px solid rgba(255,255,255,0.12);
    display: flex;
    align-items: flex-end;
    gap: 10px;
  }

  .input-wrap {
    flex: 1;
    background: rgba(255,255,255,0.13);
    border: 1px solid rgba(255,255,255,0.25);
    border-radius: 24px;
    display: flex;
    align-items: center;
    padding: 4px 6px 4px 14px;
    transition: border-color 0.2s, background 0.2s;
    gap: 6px;
  }

  .input-wrap:focus-within {
    border-color: rgba(255,255,255,0.6);
    background: rgba(255,255,255,0.2);
  }

  .input-wrap textarea {
    flex: 1;
    background: transparent;
    border: none;
    outline: none;
    color: white;
    font-family: 'Nunito', sans-serif;
    font-size: 0.92rem;
    resize: none;
    max-height: 100px;
    line-height: 1.5;
    padding: 6px 0;
  }

  .input-wrap textarea::placeholder { color: rgba(255,255,255,0.45); }

  .img-btn {
    background: rgba(255,255,255,0.15);
    border: none;
    color: white;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background 0.2s, transform 0.2s;
    flex-shrink: 0;
    font-size: 1rem;
  }

  .img-btn:hover { background: rgba(255,255,255,0.3); transform: scale(1.1); }

  .send-btn {
    width: 46px;
    height: 46px;
    border-radius: 50%;
    border: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #56ccf2, #2f80ed);
    box-shadow: 0 4px 14px rgba(47,128,237,0.5);
    transition: transform 0.2s, box-shadow 0.2s;
    flex-shrink: 0;
  }

  .send-btn:hover:not(:disabled) {
    transform: scale(1.08);
    box-shadow: 0 6px 20px rgba(47,128,237,0.7);
  }

  .send-btn:active:not(:disabled) { animation: sendBounce 0.35s ease; }
  .send-btn:disabled { opacity: 0.4; cursor: not-allowed; }

  .send-btn svg { transform: rotate(-45deg) translate(2px, -2px); }

  /* ── Image preview strip ── */
  .img-preview {
    display: flex;
    gap: 8px;
    padding: 8px 16px 0;
    flex-wrap: wrap;
  }

  .img-preview-item {
    position: relative;
    animation: imgReveal 0.3s ease forwards;
  }

  .img-preview-item img {
    width: 72px;
    height: 72px;
    object-fit: cover;
    border-radius: 10px;
    border: 2px solid rgba(255,255,255,0.4);
  }

  .img-preview-item button {
    position: absolute;
    top: -6px;
    right: -6px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: none;
    background: #ef4444;
    color: white;
    font-size: 0.65rem;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 6px rgba(0,0,0,0.3);
  }

  /* ── Join screen ── */
  .join-screen {
    position: fixed;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 20;
    padding: 20px;
  }

  .join-card {
    background: rgba(255,255,255,0.1);
    backdrop-filter: blur(24px);
    border: 1px solid rgba(255,255,255,0.25);
    border-radius: 28px;
    padding: 44px 40px;
    width: 100%;
    max-width: 380px;
    text-align: center;
    box-shadow: 0 24px 60px rgba(0,0,0,0.3);
    animation: msgPopIn 0.5s cubic-bezier(0.34,1.56,0.64,1) forwards;
  }

  .join-card .plane-icon {
    font-size: 3.5rem;
    margin-bottom: 12px;
    display: block;
    animation: sendBounce 2s ease-in-out infinite;
  }

  .join-card h2 {
    font-family: 'Pacifico', cursive;
    color: white;
    font-size: 1.8rem;
    margin-bottom: 6px;
    text-shadow: 0 2px 16px rgba(0,0,0,0.4);
  }

  .join-card p {
    color: rgba(255,255,255,0.6);
    font-size: 0.88rem;
    margin-bottom: 28px;
  }

  .join-input {
    width: 100%;
    padding: 14px 18px;
    border-radius: 16px;
    border: 1.5px solid rgba(255,255,255,0.3);
    background: rgba(255,255,255,0.12);
    color: white;
    font-family: 'Nunito', sans-serif;
    font-size: 1rem;
    outline: none;
    margin-bottom: 16px;
    transition: border-color 0.2s, background 0.2s;
    text-align: center;
  }

  .join-input:focus {
    border-color: rgba(255,255,255,0.7);
    background: rgba(255,255,255,0.2);
  }

  .join-input::placeholder { color: rgba(255,255,255,0.4); }

  .join-btn {
    width: 100%;
    padding: 14px;
    border-radius: 16px;
    border: none;
    background: linear-gradient(135deg, #56ccf2 0%, #2f80ed 100%);
    color: white;
    font-family: 'Nunito', sans-serif;
    font-size: 1rem;
    font-weight: 800;
    cursor: pointer;
    box-shadow: 0 6px 24px rgba(47,128,237,0.45);
    transition: transform 0.2s, box-shadow 0.2s;
    letter-spacing: 0.03em;
  }

  .join-btn:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 10px 30px rgba(47,128,237,0.6);
  }

  .join-btn:disabled { opacity: 0.5; cursor: not-allowed; }

  /* ── Lightbox ── */
  .lightbox {
    position: fixed;
    inset: 0;
    background: rgba(0,0,0,0.85);
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: zoom-out;
    animation: joinFade 0.2s ease;
  }

  .lightbox img {
    max-width: 92vw;
    max-height: 88vh;
    border-radius: 12px;
    box-shadow: 0 20px 60px rgba(0,0,0,0.6);
  }

  /* ── Scrollbar bottom anchor ── */
  .scroll-anchor { height: 1px; flex-shrink: 0; }

  /* ── Phase cycle button ── */
  .phase-btn {
    background: rgba(255,255,255,0.12);
    border: 1px solid rgba(255,255,255,0.2);
    color: rgba(255,255,255,0.7);
    font-size: 0.7rem;
    padding: 4px 10px;
    border-radius: 12px;
    cursor: pointer;
    font-family: 'Nunito', sans-serif;
    transition: background 0.2s;
    white-space: nowrap;
  }
  .phase-btn:hover { background: rgba(255,255,255,0.22); color: white; }

  /* ── Responsive layout ── */
@media (min-width: 768px) {
  .chat-panel {
    padding: 0 24px;
  }

  .bubble-wrap {
    max-width: 55%;
  }

  .chat-header {
    padding: 18px 32px 14px;
  }

  .messages-area {
    padding: 24px 32px 8px;
  }

  .input-bar {
    padding: 12px 32px 20px;
  }

  .img-preview {
    padding: 8px 32px 0;
  }
}

@media (min-width: 1200px) {
  .chat-panel {
    padding: 0 10%;
  }

  .bubble-wrap {
    max-width: 45%;
  }
}
`;

// ─── Avatar color generator ──────────────────────────────────────────────────
const AVATAR_COLORS = [
  ["#2f80ed", "#56ccf2"],
  ["#f7971e", "#ffd200"],
  ["#11998e", "#38ef7d"],
  ["#eb3349", "#f45c43"],
  ["#8e44ad", "#c39bd3"],
  ["#16a085", "#f4d03f"],
];
const getAvatarGradient = (name) => {
  const idx = name.charCodeAt(0) % AVATAR_COLORS.length;
  const [a, b] = AVATAR_COLORS[idx];
  return `linear-gradient(135deg, ${a}, ${b})`;
};

// ─── Cloud config ────────────────────────────────────────────────────────────
const CLOUDS = [
  { top: "8%", dur: 55, delay: 0, scale: 1.2, opacity: 0.5, width: 180 },
  { top: "18%", dur: 80, delay: -20, scale: 0.9, opacity: 0.35, width: 140 },
  { top: "30%", dur: 65, delay: -10, scale: 1.4, opacity: 0.45, width: 200 },
  { top: "45%", dur: 90, delay: -35, scale: 0.7, opacity: 0.25, width: 120 },
  { top: "60%", dur: 70, delay: -15, scale: 1.0, opacity: 0.3, width: 160 },
  { top: "75%", dur: 50, delay: -5, scale: 1.3, opacity: 0.4, width: 190 },
];

const PLANES = [
  { top: "12%", dur: 28, delay: 0, width: 52 },
  { top: "38%", dur: 40, delay: -18, width: 38 },
  { top: "62%", dur: 35, delay: -8, width: 44 },
];

// ─── Format time ─────────────────────────────────────────────────────────────
const fmt = (d) => {
  const h = d.getHours(),
    m = d.getMinutes();
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${ampm}`;
};

// ─── Main Component ──────────────────────────────────────────────────────────
const Chat = () => {
  const [name, setName] = useState("");
  const [joined, setJoined] = useState(false);
  const [connected, setConnected] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState([]); // [{dataUrl, file}]
  const [phaseIdx, setPhaseIdx] = useState(1);
  const [lightbox, setLightbox] = useState(null);

  const clientRef = useRef(null);
  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);

  // ── Sky cycle: auto-advance every 30s (demo) ──
  useEffect(() => {
    const id = setInterval(
      () => setPhaseIdx((i) => (i + 1) % SKY_PHASES.length),
      30000,
    );
    return () => clearInterval(id);
  }, []);

  // ── STOMP connection ──
  const hasJoinedRef = useRef(false);

  useEffect(() => {
    if (!joined || !name.trim()) return;
    if (hasJoinedRef.current) return; // ← prevent double-join
    hasJoinedRef.current = true;

    const client = new Client({
      webSocketFactory: () => new SockJS("http://localhost:8080/ws"),
      onConnect: () => {
        setConnected(true);
        client.subscribe("/topic/channel1", (stompMsg) => {
          const body = JSON.parse(stompMsg.body);
          setMessages((prev) => [...prev, { ...body, time: new Date() }]);
        });
        client.publish({
          destination: "/app/chat",
          body: JSON.stringify({
            sender: name,
            content: "joined the chat",
            type: "JOIN",
          }),
        });
      },
      onDisconnect: () => {
        setConnected(false);
        hasJoinedRef.current = false; // reset on disconnect
      },
    });
    client.activate();
    clientRef.current = client;
    return () => client.deactivate();
  }, [joined, name]);

  // ── Auto-scroll ──
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ── Send message ──
  const send = useCallback(() => {
    const hasText = input.trim().length > 0;
    const hasAttachment = attachments.length > 0;
    if (!hasText && !hasAttachment) return;

    const payload = {
      sender: name,
      content: input.trim(),
      type: "CHAT",
      // Images send as base64, videos send as URL
      images: attachments
        .filter((a) => a.type === "image")
        .map((a) => a.dataUrl),
      mediaUrl: attachments.find((a) => a.type === "video")?.mediaUrl || null,
      mediaType: attachments.some((a) => a.type === "video") ? "video" : null,
    };

    clientRef.current?.publish({
      destination: "/app/chat",
      body: JSON.stringify(payload),
    });

    setInput("");
    setAttachments([]);
    textareaRef.current?.focus();
  }, [input, attachments, name]);

  // ── Handle image selection ──
  const handleAttachments = (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    const readers = files.map((file) => {
      const type = file.type.startsWith("video/") ? "video" : "image";

      if (type === "image") {
        // Images stay as base64
        return new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (ev) =>
            resolve({ dataUrl: ev.target.result, name: file.name, type });
          reader.readAsDataURL(file);
        });
      } else {
        // Videos get uploaded to Spring first
        return new Promise(async (resolve) => {
          const formData = new FormData();
          formData.append("file", file);

          try {
            const res = await fetch("http://localhost:8080/api/upload", {
              method: "POST",
              body: formData,
            });
            const data = await res.json();
            // Use a blob URL just for the local preview thumbnail
            const previewUrl = URL.createObjectURL(file);
            resolve({
              dataUrl: previewUrl,
              mediaUrl: data.url,
              name: file.name,
              type,
            });
          } catch (err) {
            console.error("Video upload failed:", err);
            resolve(null);
          }
        });
      }
    });

    Promise.all(readers).then((results) => {
      setAttachments((prev) => [...prev, ...results.filter(Boolean)]);
    });

    e.target.value = "";
  };

  const removeAttachment = (idx) =>
    setAttachments((prev) => prev.filter((_, i) => i !== idx));

  // ── Textarea auto-resize + Enter to send ──
  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const handleTextareaInput = (e) => {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 100) + "px";
  };

  const sky = SKY_PHASES[phaseIdx];
  const isNight = phaseIdx >= 6;

  // ── Join screen ──
  if (!joined) {
    return (
      <>
        <style>{STYLES}</style>
        <div className="chat-container" style={{ background: sky.bg }}>
          <Stars visible={isNight} />
          <div className="cloud-layer">
            {CLOUDS.map((c, i) => (
              <div
                key={i}
                className="cloud"
                style={{
                  top: c.top,
                  width: c.width,
                  animation: `cloudDrift ${c.dur}s ${c.delay}s linear infinite`,
                }}
              >
                <CloudShape opacity={c.opacity} scale={c.scale} />
              </div>
            ))}
          </div>
          <div className="join-screen">
            <div className="join-card">
              <span className="plane-icon">✈️</span>
              <h2>SkyChat</h2>
              <p>Fly through conversations above the clouds</p>
              <input
                className="join-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) =>
                  e.key === "Enter" && name.trim() && setJoined(true)
                }
                placeholder="Your callsign..."
                autoFocus
                maxLength={24}
              />
              <button
                className="join-btn"
                disabled={!name.trim()}
                onClick={() => setJoined(true)}
              >
                Board the Flight ✈
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ── Chat screen ──
  return (
    <>
      <style>{STYLES}</style>

      <div
        className="chat-container"
        style={{ background: sky.bg, transition: "background 3s ease" }}
      >
        <Stars visible={isNight} />

        {/* Clouds */}
        <div className="cloud-layer">
          {CLOUDS.map((c, i) => (
            <div
              key={i}
              className="cloud"
              style={{
                top: c.top,
                width: c.width,
                animation: `cloudDrift ${c.dur}s ${c.delay}s linear infinite`,
              }}
            >
              <CloudShape
                opacity={isNight ? c.opacity * 0.3 : c.opacity}
                scale={c.scale}
              />
            </div>
          ))}
        </div>

        {/* Planes */}
        <div className="plane-layer">
          {PLANES.map((p, i) => (
            <div
              key={i}
              className="plane"
              style={{
                top: p.top,
                width: p.width,
                height: p.width,
                animation: `planeFly ${p.dur}s ${p.delay}s linear infinite`,
              }}
            >
              <AirplaneSVG style={{ width: "100%", height: "100%" }} />
            </div>
          ))}
        </div>

        {/* Chat panel */}
        <div className="chat-panel">
          {/* Header */}
          <div className="chat-header">
            <span style={{ fontSize: "1.5rem" }}>✈️</span>
            <div style={{ flex: 1 }}>
              <h1>SkyChat</h1>
              <div className="phase-indicator">
                {sky.name} · {name}
              </div>
            </div>
            <div
              className={`status-dot ${connected ? "" : "off"}`}
              title={connected ? "Connected" : "Disconnected"}
            />
            <button
              className="phase-btn"
              onClick={() => setPhaseIdx((i) => (i + 1) % SKY_PHASES.length)}
            >
              🌤 {sky.name}
            </button>
          </div>

          {/* Messages */}
          <div className="messages-area">
            {messages.map((m, i) => {
              if (m.type === "JOIN") {
                return (
                  <div key={i} className="join-msg">
                    ✈️ <strong>{m.sender}</strong> joined the flight
                  </div>
                );
              }

              const isMine = m.sender === name;
              return (
                <div
                  key={i}
                  className={`msg-row ${isMine ? "mine" : "theirs"}`}
                  style={{ animationDelay: `${Math.min(i * 0.03, 0.15)}s` }}
                >
                  <div
                    className="avatar"
                    style={{ background: getAvatarGradient(m.sender) }}
                  >
                    {m.sender.slice(0, 2).toUpperCase()}
                  </div>

                  <div className="bubble-wrap">
                    {!isMine && <div className="sender-name">{m.sender}</div>}

                    {m.content && (
                      <div className={`bubble ${isMine ? "mine" : "theirs"}`}>
                        {m.content}
                      </div>
                    )}

                    {/* Images */}
                    {m.images?.map((src, j) => (
                      <div
                        key={j}
                        className={`bubble ${isMine ? "mine" : "theirs"}`}
                        style={{ padding: 6 }}
                      >
                        <img
                          src={src}
                          alt="shared"
                          onClick={() => setLightbox(src)}
                        />
                      </div>
                    ))}

                    {/* Video */}
                    {m.mediaType === "video" && m.mediaUrl && (
                      <div
                        className={`bubble ${isMine ? "mine" : "theirs"}`}
                        style={{ padding: 6 }}
                      >
                        <video
                          src={m.mediaUrl}
                          controls
                          style={{
                            maxWidth: "100%",
                            maxHeight: 260,
                            borderRadius: 10,
                            display: "block",
                          }}
                        />
                      </div>
                    )}

                    <div className="msg-time">{m.time ? fmt(m.time) : ""}</div>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} className="scroll-anchor" />
          </div>

          {/* Image previews */}
          {attachments.length > 0 && (
            <div className="img-preview">
              {attachments.map((att, i) => (
                <div key={i} className="img-preview-item">
                  {att.type === "video" ? (
                    <video
                      src={att.dataUrl}
                      style={{
                        width: 72,
                        height: 72,
                        objectFit: "cover",
                        borderRadius: 10,
                        border: "2px solid rgba(255,255,255,0.4)",
                      }}
                    />
                  ) : (
                    <img src={att.dataUrl} alt="preview" />
                  )}
                  {/* Small badge so user knows it's a video */}
                  {att.type === "video" && (
                    <span
                      style={{
                        position: "absolute",
                        bottom: 2,
                        left: 4,
                        fontSize: "0.6rem",
                        color: "white",
                        background: "rgba(0,0,0,0.6)",
                        borderRadius: 4,
                        padding: "1px 4px",
                      }}
                    >
                      ▶
                    </span>
                  )}
                  <button
                    onClick={() =>
                      setAttachments((prev) => prev.filter((_, j) => j !== i))
                    }
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Input bar */}
          <div className="input-bar">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*, video/*"
              multiple
              style={{ display: "none" }}
              onChange={handleAttachments}
            />
            <div className="input-wrap">
              <textarea
                ref={textareaRef}
                value={input}
                onInput={handleTextareaInput}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Transmit a message…"
                rows={1}
              />
              <button
                className="img-btn"
                title="Attach image"
                onClick={() => fileInputRef.current?.click()}
              >
                📎
              </button>
            </div>
            <button
              className="send-btn"
              onClick={send}
              disabled={!input.trim() && attachments.length === 0}
              title="Send"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="white"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Lightbox */}
      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="full size" />
        </div>
      )}
    </>
  );
};

export default Chat;
