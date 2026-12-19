// A small physics-y confetti burst for badge/streak/secret-note/review
// moments. Instead of plain colored squares, each piece is one of the app's
// 5 pastry-character icons tumbling through the air — on-brand for a bun
// app. Creates a transient full-viewport canvas and removes itself once the
// burst settles. Skipped entirely under prefers-reduced-motion.
import { PASTRY_ICONS, pastryIconUrl } from "./utils.js";

const images = Object.fromEntries(
  PASTRY_ICONS.map((name) => {
    const img = new Image();
    img.src = pastryIconUrl(name);
    return [name, img];
  })
);

export function burstConfettiFrom(element) {
  const rect = element.getBoundingClientRect();
  burstConfettiAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
}

export function burstConfettiAt(originX, originY) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999;";
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");

  const pieces = Array.from({ length: 36 }, () => ({
    x: originX,
    y: originY,
    vx: (Math.random() - 0.5) * 9,
    vy: Math.random() * -9 - 3,
    size: Math.random() * 10 + 22,
    icon: PASTRY_ICONS[Math.floor(Math.random() * PASTRY_ICONS.length)],
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 0.25,
  }));

  let frame = 0;
  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of pieces) {
      p.vy += 0.35;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      if (p.y < canvas.height + 30) alive = true;
      const img = images[p.icon];
      if (img.complete) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.drawImage(img, -p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      }
    }
    frame++;
    if (alive && frame < 150) requestAnimationFrame(tick);
    else canvas.remove();
  }
  tick();
}
