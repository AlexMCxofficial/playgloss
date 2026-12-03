// Guest-only lobby game. All state lives in this page. MIT License (see LICENSE).
var QuizFlight = (function () {
  "use strict";

  var WIDTH = 384, HEIGHT = 256, GLIDER_X = 86, RADIUS = 9;
  var GATE_WIDTH = 34, GATE_SPACING = 146, FIRST_GATE = 286, GOAL = 100;
  var STEP = 1 / 120, FLAP = -235, GRAVITY = 720;

  function outcome(score) {
    if (score >= GOAL) return { title: "You Win", medal: "" };
    return {
      title: "Game Over",
      medal: score >= 30 ? "Gold" : score >= 20 ? "Silver" : score >= 10 ? "Bronze" : ""
    };
  }

  function createRun(random) {
    var gates = [], center = HEIGHT / 2;
    var run = { y: center, velocity: 0, score: 0, gates: gates, ended: false };
    function addGate(x) {
      center = Math.max(71, Math.min(HEIGHT - 71, center + (random() - 0.5) * 76));
      gates.push({ x: x, center: center, cleared: false });
    }
    addGate(FIRST_GATE);
    addGate(FIRST_GATE + GATE_SPACING);

    run.flap = function () { if (!run.ended) run.velocity = FLAP; };
    run.step = function () {
      if (run.ended) return;
      run.velocity += GRAVITY * STEP;
      run.y += run.velocity * STEP;
      if (run.y < RADIUS || run.y > HEIGHT - RADIUS) {
        run.ended = true;
        return;
      }
      var speed = 140 + Math.min(run.score, 60);
      var halfGap = run.halfGap();
      for (var gate of gates) {
        gate.x -= speed * STEP;
        if (gate.x < GLIDER_X + RADIUS && gate.x + GATE_WIDTH > GLIDER_X - RADIUS &&
            Math.abs(run.y - gate.center) + RADIUS > halfGap) {
          run.ended = true;
          return;
        }
        if (!gate.cleared && gate.x + GATE_WIDTH <= GLIDER_X - RADIUS) {
          gate.cleared = true;
          run.score += 1;
          if (run.score === GOAL) {
            run.ended = true;
            return;
          }
        }
      }
      if (gates[0].x + GATE_WIDTH < 0) {
        gates.shift();
        addGate(gates[gates.length - 1].x + GATE_SPACING);
      }
    };
    run.halfGap = function () { return 54 - Math.min(run.score, 40) / 5; };
    return run;
  }

  function cover(context, img, x, y, width, height) {
    var scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    var sourceWidth = width / scale, sourceHeight = height / scale;
    context.drawImage(img, (img.naturalWidth - sourceWidth) / 2, (img.naturalHeight - sourceHeight) / 2,
      sourceWidth, sourceHeight, x, y, width, height);
  }

  function drawSky(context) {
    var sky = context.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, "#15234a");
    sky.addColorStop(1, "#40376e");
    context.fillStyle = sky;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = "#b5b8e5";
    [[27, 34], [63, 197], [112, 61], [166, 23], [192, 175], [246, 95], [310, 40], [360, 166]].forEach(function (star) {
      context.fillRect(star[0], star[1], 2, 2);
    });
  }

  function draw(context, run, sky, avatar, square) {
    context.drawImage(sky, 0, 0, WIDTH, HEIGHT);
    var halfGap = run.halfGap();
    run.gates.forEach(function (gate) {
      var top = gate.center - halfGap, bottom = gate.center + halfGap;
      context.fillStyle = "#28b9a7";
      context.fillRect(gate.x, 0, GATE_WIDTH, top);
      context.fillRect(gate.x, bottom, GATE_WIDTH, HEIGHT - bottom);
      context.fillStyle = "#a5f3db";
      context.fillRect(gate.x, top - 4, GATE_WIDTH, 4);
      context.fillRect(gate.x, bottom, GATE_WIDTH, 4);
    });
    context.save();
    context.translate(GLIDER_X, run.y);
    context.rotate(Math.max(-0.4, Math.min(0.55, run.velocity / 550)));
    context.beginPath();
    if (avatar) {
      if (square) context.rect(-RADIUS, -RADIUS, 2 * RADIUS, 2 * RADIUS);
      else context.arc(0, 0, RADIUS, 0, Math.PI * 2);
      context.save();
      context.clip();
      context.fillStyle = "#24263c";
      context.fillRect(-RADIUS, -RADIUS, 2 * RADIUS, 2 * RADIUS);
      cover(context, avatar, -RADIUS, -RADIUS, 2 * RADIUS, 2 * RADIUS);
      context.restore();
      context.lineWidth = 1.5;
      context.strokeStyle = "#fff";
      context.stroke();
    } else {
      context.fillStyle = "#ffd365";
      context.moveTo(12, 0);
      context.lineTo(-10, -8);
      context.lineTo(-6, 0);
      context.lineTo(-10, 8);
      context.closePath();
      context.fill();
    }
    context.restore();
  }

  function create(art) {
    var el = QuizView.el;
    var root = el("details", "quiz-panel quiz-flight"), stage = el("div", "quiz-flight-stage");
    var canvas = el("canvas"), result = el("div", "quiz-flight-result");
    var heading = el("h2"), finalScore = el("p"), medal = el("span", "quiz-flight-medal");
    var score = el("span", "quiz-flight-score"), button = QuizView.button("Start flight", activate);
    var sky = el("canvas"), context = canvas.getContext("2d"), skyContext = sky.getContext("2d");
    if (!context || !skyContext) return null;
    var run = createRun(Math.random), playing = false, disposed = false, frame = 0, previous = 0, elapsed = 0;
    var avatar, square = art && art.shape === "square";

    var scale = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
    canvas.width = sky.width = Math.round(WIDTH * scale);
    canvas.height = sky.height = Math.round(HEIGHT * scale);
    context.scale(canvas.width / WIDTH, canvas.height / HEIGHT);
    skyContext.scale(sky.width / WIDTH, sky.height / HEIGHT);
    drawSky(skyContext);
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", "Flight controls. Press Space or Up to flap.");
    result.setAttribute("role", "status");
    result.append(heading, finalScore, medal);
    result.hidden = true;
    stage.append(canvas, result);
    var controls = el("div", "quiz-flight-controls");
    controls.append(button, score);
    root.append(el("summary", "", "Play Gloss Flight"), el("p", "note", "Tap or press Space to fly through 100 gates."), stage, controls);
    score.textContent = "0 / " + GOAL;
    paint();
    if (art) {
      loadArtwork(art.avatar, function (img) { avatar = img; });
      loadArtwork(art.banner, function (img) {
        cover(skyContext, img, 0, 0, WIDTH, HEIGHT);
        skyContext.fillStyle = "rgba(16, 23, 44, 0.26)";
        skyContext.fillRect(0, 0, WIDTH, HEIGHT);
      });
    }

    function paint() { draw(context, run, sky, avatar, square); }

    function loadArtwork(src, apply) {
      if (!src) return;
      var img = new Image();
      img.onload = function () {
        if (disposed || !img.naturalWidth || !img.naturalHeight) return;
        apply(img);
        paint();
      };
      img.src = src;
    }

    function pause() {
      if (frame) cancelAnimationFrame(frame);
      frame = previous = elapsed = 0;
    }

    function resume() {
      if (playing && !disposed && root.open && !document.hidden && !frame) frame = requestAnimationFrame(tick);
    }

    function activate() {
      if (disposed) return;
      if (!playing) {
        run = createRun(Math.random);
        playing = true;
        result.hidden = true;
        button.textContent = "Flap";
        score.textContent = "0 / " + GOAL;
      }
      run.flap();
      resume();
    }

    function tick(now) {
      frame = 0;
      if (previous) elapsed += Math.min((now - previous) / 1000, 0.05);
      previous = now;
      var before = run.score;
      while (elapsed >= STEP && !run.ended) {
        run.step();
        elapsed -= STEP;
      }
      if (run.score !== before) score.textContent = run.score + " / " + GOAL;
      paint();
      if (!run.ended) return resume();

      playing = false;
      pause();
      var end = outcome(run.score);
      heading.textContent = end.title;
      finalScore.textContent = run.score + " / " + GOAL + " gates";
      medal.textContent = end.medal ? end.medal + " medal" : "";
      medal.dataset.medal = end.medal.toLowerCase();
      medal.hidden = !end.medal;
      result.hidden = false;
      button.textContent = "Try again";
      if (document.activeElement === canvas) button.focus();
    }

    function visibility() { if (document.hidden) pause(); else resume(); }
    root.addEventListener("toggle", function () { if (root.open) resume(); else pause(); });
    canvas.addEventListener("pointerdown", function (event) {
      if (event.button !== 0 || run.ended) return;
      event.preventDefault();
      canvas.focus({ preventScroll: true });
      activate();
    });
    canvas.addEventListener("keydown", function (event) {
      if (event.key !== " " && event.key !== "ArrowUp") return;
      event.preventDefault();
      if (!event.repeat) activate();
    });
    document.addEventListener("visibilitychange", visibility);
    return {
      el: root,
      dispose: function () {
        disposed = true;
        pause();
        document.removeEventListener("visibilitychange", visibility);
      }
    };
  }

  return { create: create, createRun: createRun, outcome: outcome };
})();
if (typeof module !== "undefined" && module.exports) module.exports = QuizFlight;
