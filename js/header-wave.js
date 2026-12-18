// Slow two-layer sine-wave animation drawn behind the app header, replacing
// a flat gradient with a little life. Purely decorative — skipped entirely
// under prefers-reduced-motion.
const LAYERS = [
  { color: "rgba(242,177,52,0.35)", amp: 10, speed: 0.018, yoff: 0.55 },
  { color: "rgba(255,255,255,0.16)", amp: 7, speed: 0.025, yoff: 0.72 },
];

export function startHeaderWave(canvas) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");

  function resize() {
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
  }
  resize();
  window.addEventListener("resize", resize);

  let t = 0;
  function draw() {
    const w = canvas.width;
    const h = canvas.height;
    if (w > 0 && h > 0) {
      ctx.clearRect(0, 0, w, h);
      for (const layer of LAYERS) {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 10) {
          const y = h * layer.yoff + Math.sin(x * 0.02 + t * layer.speed) * layer.amp;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = layer.color;
        ctx.fill();
      }
    }
    t += 1;
    requestAnimationFrame(draw);
  }
  draw();
}
