// A small physics-y confetti burst for badge/streak/secret-note unlock
// moments. Creates a transient full-viewport canvas and removes itself once
// the burst settles. Skipped entirely under prefers-reduced-motion.
const COLORS = ["#d9534f", "#f2b134", "#2e9e8c", "#f28dab"];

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

  const pieces = Array.from({ length: 50 }, () => ({
    x: originX,
    y: originY,
    vx: (Math.random() - 0.5) * 10,
    vy: Math.random() * -9 - 3,
    size: Math.random() * 6 + 4,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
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
      if (p.y < canvas.height + 20) alive = true;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
    frame++;
    if (alive && frame < 150) requestAnimationFrame(tick);
    else canvas.remove();
  }
  tick();
}
