(function () {
  "use strict";

  // palette selection: #p1 … #p6 re-themes the fonts (see styles.css)
  var pal = (location.hash || "").match(/^#p([1-6])$/);
  if (pal) document.documentElement.setAttribute("data-palette", pal[1]);

  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });

    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "Open menu");
      }
    });
  }

  var y = document.getElementById("year");
  if (y) y.textContent = String(new Date().getFullYear());

  var form = document.querySelector(".signal-form");
  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = form.querySelector("button");
      var input = form.querySelector("input");
      if (!btn || !input || !input.value) return;
      var prev = btn.textContent;
      btn.textContent = "Subscribed";
      btn.disabled = true;
      input.value = "";
      setTimeout(function () {
        btn.textContent = prev;
        btn.disabled = false;
      }, 2200);
    });
  }

  initFallingLights();

  function initFallingLights() {
    var canvas = document.getElementById("lights-canvas");
    if (!canvas || !canvas.getContext) return;

    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce && reduce.matches) return;

    var ctx = canvas.getContext("2d");
    var hero = canvas.parentElement;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var width = 0;
    var height = 0;
    var particles = [];
    var running = true;
    var last = 0;

    function rand(min, max) {
      return min + Math.random() * (max - min);
    }

    function resize() {
      var rect = hero.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // mode "spread": fill the screen (first load / resize)
    // mode "enter": a new batch dropping in from above
    function spawn(mode) {
      return {
        x: rand(-30, width + 30),
        y: mode === "enter" ? rand(-260, -12) : rand(-height, height),
        r: Math.random() < 0.3 ? rand(0.7, 1.4) : rand(1.2, 3),
        vy: rand(8, 55),
        vx: 0,
        mass: rand(0.35, 2),
        phase: rand(0, Math.PI * 2),
        twk: rand(0.8, 3.2),
        flut: rand(0.5, 3),
        flutAmp: rand(4, 26),
        windBias: rand(-0.35, 0.35),
        alpha: rand(0.5, 1),
        age: 0,
        life: rand(7, 13)
      };
    }

    // wind: irregular random walk — direction changes at uneven moments,
    // eased so it never reads as a smooth pendulum swing
    var wind = { base: 0, target: rand(-70, 70), hold: 0, gust: 0 };
    var gustTimer = 0;
    var gustPower = 0;
    var cooldown = 0;

    function updateWind(dt) {
      // re-roll the wind target at uneven intervals
      wind.hold -= dt;
      if (wind.hold <= 0) {
        wind.hold = rand(0.7, 3.4);
        // biased roll: often weak, sometimes strong, any direction
        var mag = Math.random() < 0.35 ? rand(60, 150) : rand(0, 70);
        wind.target = (Math.random() < 0.5 ? -1 : 1) * mag;
      }
      // different ease rates hide any rhythm
      var ease = rand(0.6, 2.2) * dt;
      wind.base += (wind.target - wind.base) * Math.min(1, ease);

      // gusts at random moments, random strength/sign
      gustTimer -= dt;
      if (gustTimer <= 0) {
        gustTimer = rand(1.2, 5.5);
        gustPower = rand(40, 170) * (Math.random() < 0.5 ? -1 : 1);
      }
      wind.gust += (gustPower - wind.gust) * Math.min(1, dt * rand(0.8, 2));
    }

    // a new batch flips the prevailing wind to the opposite heading
    function newBatchWind() {
      var sign = wind.base >= 0 ? -1 : 1;
      wind.target = sign * rand(80, 170);
      wind.hold = rand(2.5, 5.5);
      wind.gust *= 0.3;
      gustPower = sign * rand(30, 90);
      gustTimer = rand(2, 5);
    }

    function seedBatch(mode) {
      var count = Math.round(width / 12);
      count = Math.max(30, Math.min(count, 120));
      particles = [];
      for (var i = 0; i < count; i++) particles.push(spawn(mode));
    }

    function drawLight(p, tailX, tailY) {
      // fade in on birth, fade out over the last stretch of life
      var fade = 1;
      if (p.age < 0.8) fade = p.age / 0.8;
      var tail = p.life - p.age;
      if (tail < 2.5) fade *= Math.max(0, tail / 2.5);
      if (fade <= 0) return false;

      var twinkle = 0.7 + 0.3 * Math.sin(p.phase * p.twk);
      var a = Math.min(1, p.alpha * twinkle * fade);
      var x = p.x;
      var y = p.y;

      // motion tail — length follows actual velocity so fast, wind-blown
      // particles trail visibly and you can read their direction
      var sp = Math.hypot(p.vx, p.vy);
      if (sp > 3) {
        var ang = Math.atan2(p.vy, p.vx);
        var streakLen = Math.min(64, 10 + sp * 0.3);
        var sx = x - Math.cos(ang) * streakLen;
        var sy = y - Math.sin(ang) * streakLen;
        var sg = ctx.createLinearGradient(sx, sy, x, y);
        sg.addColorStop(0, "rgba(236, 72, 200, 0)");
        sg.addColorStop(0.6, "rgba(255, 100, 220," + a * 0.5 + ")");
        sg.addColorStop(1, "rgba(255, 150, 235," + a * 0.95 + ")");
        ctx.strokeStyle = sg;
        ctx.lineWidth = p.r * 1.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(x, y);
        ctx.stroke();
      }

      // pink bloom
      var g = ctx.createRadialGradient(x, y, 0, x, y, p.r * 6.5);
      g.addColorStop(0, "rgba(255, 210, 247," + a + ")");
      g.addColorStop(0.3, "rgba(255, 110, 225," + a * 0.85 + ")");
      g.addColorStop(1, "rgba(236, 72, 200, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, p.r * 6.5, 0, Math.PI * 2);
      ctx.fill();

      // hot core
      ctx.fillStyle = "rgba(255, 240, 252," + Math.min(1, a + 0.3) + ")";
      ctx.beginPath();
      ctx.arc(x, y, p.r * 1.1, 0, Math.PI * 2);
      ctx.fill();
      return true;
    }

    function frame(ts) {
      if (!running) return;
      var dt = last ? Math.min((ts - last) / 1000, 0.05) : 0.016;
      last = ts;

      updateWind(dt);
      var windNow = wind.base + wind.gust;

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";

      var alive = 0;
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        var prevX = p.x;
        var prevY = p.y;
        p.age += dt;

        if (p.age >= p.life) {
          particles.splice(i, 1);
          continue;
        }

        // per-particle wind: shared gust + personal bias so they never move in lockstep
        var pw = (windNow * (1 + p.windBias)) / p.mass;
        p.vx += (pw - p.vx) * Math.min(1, dt * rand(0.7, 2.4));
        p.phase += dt * 1.6;

        p.x += p.vx * dt;
        p.y += p.vy * dt;

        // individual flutter — each particle wobbles at its own rhythm/amplitude
        p.x += Math.sin(p.phase * p.flut) * p.flutAmp * dt;
        p.y += Math.cos(p.phase * p.flut * 0.7) * p.flutAmp * 0.5 * dt;

        if (p.y - p.r * 5 > height || p.x < -60 || p.x > width + 60) {
          particles.splice(i, 1);
          continue;
        }

        if (drawLight(p, prevX, prevY)) alive++;
      }

      // batch lifecycle: when the last light dies, pause, then send a
      // fresh batch in from above on a new wind direction
      if (alive === 0) {
        if (cooldown > 0) {
          cooldown -= dt;
        } else {
          newBatchWind();
          seedBatch("enter");
          cooldown = rand(0.8, 1.8);
        }
      }

      ctx.globalCompositeOperation = "source-over";
      requestAnimationFrame(frame);
    }

    resize();
    seedBatch("spread");
    requestAnimationFrame(frame);

    window.addEventListener("resize", function () {
      resize();
      seedBatch("spread");
      cooldown = 0;
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        running = false;
      } else if (!running) {
        running = true;
        last = 0;
        requestAnimationFrame(frame);
      }
    });
  }
})();
