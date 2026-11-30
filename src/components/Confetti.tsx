"use client";

import { useState } from "react";

const COLORS = ["#2B5A9A", "#E0061F", "#0B874B", "#FC5E13", "#8B5CF6", "#FFC107"];

// A few seconds of falling paper after a hand-in, like Canvas. Only created on the click, so it never differs between server and browser.
export default function Confetti() {
  const [bits] = useState(() => Array.from({ length: 60 }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 0.8, dur: 2 + Math.random() * 1.5, color: COLORS[i % COLORS.length], size: 6 + Math.random() * 6 })));
  return (
    <div aria-hidden="true" data-testid="confetti" style={{ position: "fixed", inset: 0, pointerEvents: "none", overflow: "hidden", zIndex: 9999 }}>
      <style>{"@keyframes krea-fall { from { transform: translateY(-10vh) rotate(0deg); opacity: 1 } to { transform: translateY(110vh) rotate(720deg); opacity: 0.8 } }"}</style>
      {bits.map((b, i) => (
        <span key={i} style={{ position: "absolute", top: 0, left: `${b.left}%`, width: b.size, height: b.size * 0.6, background: b.color, animation: `krea-fall ${b.dur}s ${b.delay}s linear forwards` }} />
      ))}
    </div>
  );
}
