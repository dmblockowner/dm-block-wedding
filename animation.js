/* Falling marigold and rose petals, golden bokeh, floating rings, soft camera flash. */
(function () {
  "use strict";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const layer = document.createElement("div");
  layer.className = "wedding-bg";
  layer.setAttribute("aria-hidden", "true");
  const canvas = document.createElement("canvas");
  const flash = document.createElement("div");
  flash.className = "camera-flash";
  layer.append(canvas, flash);
  document.body.prepend(layer);

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const ROSE = ["#e4566f", "#cc3b5a", "#f08597"];
  const MARIGOLD = ["#ff9a1f", "#ffb72e", "#f56c00"];

  let width = 0;
  let height = 0;
  let particles = [];
  let isSmall = null;
  let frameId = 0;
  let flashTimer = 0;
  let lastTime = 0;

  const random = (min, max) => min + Math.random() * (max - min);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  /* Glows and rings are drawn once, then reused: much cheaper on phones. */
  function makeSprite(size, draw) {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = size;
    draw(sprite.getContext("2d"), size);
    return sprite;
  }

  const bokehSprite = makeSprite(128, (c, s) => {
    const glow = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    glow.addColorStop(0, "rgba(255, 214, 120, 0.95)");
    glow.addColorStop(0.55, "rgba(255, 184, 60, 0.45)");
    glow.addColorStop(1, "rgba(255, 184, 60, 0)");
    c.fillStyle = glow;
    c.fillRect(0, 0, s, s);
  });

  const ringSprite = makeSprite(160, (c, s) => {
    const gold = c.createLinearGradient(0, 0, s, s);
    gold.addColorStop(0, "#ffe29a");
    gold.addColorStop(0.5, "#d9971f");
    gold.addColorStop(1, "#ffd36b");
    c.strokeStyle = gold;
    c.lineWidth = 7;
    c.beginPath();
    c.arc(s * 0.39, s * 0.54, s * 0.24, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(s * 0.61, s * 0.46, s * 0.24, 0, Math.PI * 2);
    c.stroke();
  });

  function makePetal(anywhere) {
    const marigold = Math.random() < 0.55;
    return {
      type: marigold ? "marigold" : "rose",
      color: pick(marigold ? MARIGOLD : ROSE),
      x: random(0, width),
      y: anywhere ? random(0, height) : random(-60, -20),
      size: random(7, 14),
      speed: random(22, 52),
      sway: random(10, 38),
      swaySpeed: random(0.4, 1.1),
      phase: random(0, Math.PI * 2),
      angle: random(0, Math.PI * 2),
      spin: random(-0.9, 0.9),
      flip: random(0.6, 1.8),
      alpha: random(0.55, 0.85)
    };
  }

  function makeBokeh() {
    return {
      type: "bokeh",
      x: random(0, width),
      y: random(0, height),
      size: random(14, 70),
      speed: random(4, 13),
      phase: random(0, Math.PI * 2),
      alpha: random(0.2, 0.55)
    };
  }

  function makeRing(index, total) {
    return {
      type: "ring",
      /* spread the rings across the width so they do not bunch up */
      x: ((index + 0.5) / total) * width + random(-40, 40),
      y: random(height * 0.1, height * 0.9),
      size: random(60, 120),
      speed: random(5, 11),
      phase: random(0, Math.PI * 2),
      alpha: random(0.3, 0.5)
    };
  }

  function seed() {
    const petals = isSmall ? 12 : 30;
    const bokeh = isSmall ? 8 : 18;
    const rings = isSmall ? 2 : 4;
    particles = [];
    for (let i = 0; i < bokeh; i++) particles.push(makeBokeh());
    for (let i = 0; i < rings; i++) particles.push(makeRing(i, rings));
    for (let i = 0; i < petals; i++) particles.push(makePetal(true));
  }

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const small = width < 768;
    if (small !== isSmall) {
      isSmall = small;
      seed();
    }
  }

  function drawPetal(p, time) {
    const s = p.size;
    ctx.save();
    ctx.translate(p.x + Math.sin(time * p.swaySpeed + p.phase) * p.sway, p.y);
    ctx.rotate(p.angle);
    ctx.scale(0.35 + 0.65 * Math.abs(Math.cos(time * p.flip + p.phase)), 1); // tumbling
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    if (p.type === "rose") {
      ctx.moveTo(0, s);
      ctx.bezierCurveTo(-s * 1.25, s * 0.35, -s * 0.9, -s, 0, -s * 0.55);
      ctx.bezierCurveTo(s * 0.9, -s, s * 1.25, s * 0.35, 0, s);
    } else {
      /* narrow base with a frilled tip */
      ctx.moveTo(0, s);
      ctx.quadraticCurveTo(-s * 0.85, s * 0.1, -s * 0.72, -s * 0.6);
      ctx.quadraticCurveTo(-s * 0.5, -s * 1.05, -s * 0.24, -s * 0.68);
      ctx.quadraticCurveTo(0, -s * 1.15, s * 0.24, -s * 0.68);
      ctx.quadraticCurveTo(s * 0.5, -s * 1.05, s * 0.72, -s * 0.6);
      ctx.quadraticCurveTo(s * 0.85, s * 0.1, 0, s);
    }
    ctx.fill();
    ctx.restore();
  }

  function draw(time, delta) {
    ctx.clearRect(0, 0, width, height);

    particles.forEach((p, index) => {
      if (p.type === "bokeh") {
        p.y -= p.speed * delta;
        if (p.y < -p.size) { p.y = height + p.size; p.x = random(0, width); }
        ctx.globalAlpha = p.alpha * (0.7 + 0.3 * Math.sin(time * 0.8 + p.phase));
        ctx.drawImage(bokehSprite, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (p.type === "ring") {
        p.y -= p.speed * delta;
        if (p.y < -p.size) p.y = height + p.size;
        ctx.save();
        ctx.translate(p.x + Math.sin(time * 0.25 + p.phase) * 24, p.y);
        ctx.rotate(Math.sin(time * 0.35 + p.phase) * 0.35);
        ctx.globalAlpha = p.alpha;
        ctx.drawImage(ringSprite, -p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      } else {
        p.y += p.speed * delta;
        p.angle += p.spin * delta;
        if (p.y > height + 30) particles[index] = makePetal(false);
        drawPetal(p, time);
      }
    });
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    const delta = Math.min((now - lastTime) / 1000, 0.05); // no jumps after tab switch
    lastTime = now;
    draw(now / 1000, delta);
    frameId = requestAnimationFrame(loop);
  }

  function scheduleFlash() {
    flashTimer = window.setTimeout(() => {
      if (!document.hidden) {
        flash.style.setProperty("--flash-x", random(10, 90) + "%");
        flash.style.setProperty("--flash-y", random(10, 70) + "%");
        flash.classList.remove("fire");
        void flash.offsetWidth; // restarts the CSS animation
        flash.classList.add("fire");
      }
      scheduleFlash();
    }, random(9000, 18000));
  }

  function stop() {
    cancelAnimationFrame(frameId);
    clearTimeout(flashTimer);
    flash.classList.remove("fire");
    ctx.clearRect(0, 0, width, height);
  }

  function start() {
    stop();
    if (reducedMotion.matches) return;
    lastTime = performance.now();
    frameId = requestAnimationFrame(loop);
    scheduleFlash();
  }

  window.addEventListener("resize", resize);
  reducedMotion.addEventListener?.("change", start);
  resize();
  start();
})();
