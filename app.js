/* ==========================================================================
   Foxback — Webpage Logic (Animated Wave, AI/SI Swap, Lightbox, Tabs, Copy)
   ========================================================================== */

(() => {
  // 1. Vivid Animated Fox Orange ASCII Rewind Wave Canvas behind Hero Mascot
  function startHeroWaveCanvas() {
    const canvas = document.getElementById("hero-wave-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const glyphs = ["·", ":", "-", "=", "+", "<", "«", "#", "@"];

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = rect.width || 1100;
      height = rect.height || 460;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener("resize", resize);

    function draw(t) {
      const isLight = document.documentElement.getAttribute("data-theme") === "light";
      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = 110;

      // Rich layered Fox Orange horizon backlight (wide warm sweep + crisp mascot halo)
      const wideGlow = ctx.createRadialGradient(cx, cy + 16, 16, cx, cy + 16, width * 0.44);
      if (isLight) {
        wideGlow.addColorStop(0, "rgba(249, 115, 22, 0.22)");
        wideGlow.addColorStop(0.45, "rgba(234, 88, 12, 0.08)");
        wideGlow.addColorStop(1, "rgba(249, 115, 22, 0)");
      } else {
        wideGlow.addColorStop(0, "rgba(249, 115, 22, 0.32)");
        wideGlow.addColorStop(0.38, "rgba(234, 88, 12, 0.13)");
        wideGlow.addColorStop(0.72, "rgba(194, 65, 12, 0.04)");
        wideGlow.addColorStop(1, "rgba(249, 115, 22, 0)");
      }
      ctx.fillStyle = wideGlow;
      ctx.fillRect(0, 0, width, height);

      // Subtle glowing ribbon wave line under the ASCII matrix for crisp fluid depth
      ctx.save();
      ctx.beginPath();
      for (let x = 40; x <= width - 40; x += 8) {
        const normX = (x / width) * Math.PI * 3.0 - Math.PI * 1.5;
        const edgeFade = Math.max(0, 1 - Math.pow(Math.abs((x - cx) / (width * 0.46)), 2));
        const y = cy + (Math.cos(normX + t * 1.4) * 34 + Math.sin(normX * 1.9 + t * 0.9) * 10) * edgeFade;
        if (x === 40) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = isLight ? "rgba(234, 88, 12, 0.25)" : "rgba(251, 146, 60, 0.34)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Sweeping high-contrast ASCII rewind wave
      const cellX = 14;
      const cellY = 16;
      const cols = Math.floor(width / cellX);
      const rows = 14;
      const topPad = 18;

      ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let r = 0; r < rows; r++) {
        const py = topPad + r * cellY;
        const yFade = Math.max(0, 1 - Math.abs(r - 5.2) / 7.8);
        for (let c = 0; c < cols; c++) {
          const px = c * cellX + cellX * 0.5;
          const normX = (px / width) * Math.PI * 3.0 - Math.PI * 1.5;
          const xFade = Math.max(0, 1 - Math.pow(Math.abs((px - cx) / (width * 0.48)), 1.65));

          const w1 = Math.cos(normX + t * 1.4) * 2.9 + Math.sin(normX * 1.9 + t * 0.9) * 0.8 + 5.4;
          const w2 = Math.sin(normX * 0.9 + t * 1.0) * 2.4 + 6.2;

          const d1 = Math.abs(r - w1);
          const d2 = Math.abs(r - w2);
          const i1 = Math.max(0, 1 - d1 / 2.35);
          const i2 = Math.max(0, 1 - d2 / 2.1) * 0.7;
          const intensity = Math.min(1, Math.max(i1, i2)) * xFade * yFade;

          if (intensity < 0.08) continue;

          const gIdx = Math.min(glyphs.length - 1, Math.floor(intensity * glyphs.length));
          const alpha = isLight ? Math.min(0.68, intensity * 0.78) : Math.min(0.95, intensity * 1.05);

          if (intensity > 0.58) {
            ctx.fillStyle = isLight
              ? `rgba(194, 65, 12, ${alpha})`
              : `rgba(255, 215, 160, ${alpha})`;
          } else {
            ctx.fillStyle = isLight
              ? `rgba(234, 88, 12, ${alpha})`
              : `rgba(249, 115, 22, ${alpha})`;
          }
          ctx.fillText(glyphs[gIdx], px, py);
        }
      }
    }

    draw(0);
    if (reducedMotion) return;

    const start = performance.now();
    function loop(now) {
      if (!document.hidden) {
        draw((now - start) / 1000);
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  // 2. Active Terminal Scramble Swap: AI <-> SI in Hero Title
  function startAiSiSwap() {
    const el = document.getElementById("ai-si-swap");
    if (!el) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return;

    const words = ["AI", "SI"];
    const scrambleChars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ01<>/#";
    let idx = 0;

    function flipToNext() {
      idx = (idx + 1) % words.length;
      const target = words[idx];
      let step = 0;
      const totalSteps = 8;
      el.classList.add("is-scrambling");

      const timer = setInterval(() => {
        step++;
        if (step >= totalSteps) {
          clearInterval(timer);
          el.textContent = target;
          el.classList.remove("is-scrambling");
          return;
        }
        const first =
          step > 5
            ? target[0]
            : scrambleChars[Math.floor(Math.random() * scrambleChars.length)];
        const second =
          step > 3
            ? target[1]
            : scrambleChars[Math.floor(Math.random() * scrambleChars.length)];
        el.textContent = first + second;
      }, 38);
    }

    setInterval(() => {
      if (!document.hidden) flipToNext();
    }, 2400);
  }

  // 3. Full-Size Preview Lightbox
  function wireLightbox() {
    const modal = document.getElementById("preview-lightbox");
    const openImgBtn = document.getElementById("open-lightbox-btn");
    const openTextBtn = document.getElementById("view-fullsize-btn");
    const closeBtn = document.getElementById("close-lightbox-btn");
    if (!modal) return;

    const open = () => {
      modal.hidden = false;
      document.body.style.overflow = "hidden";
    };
    const close = () => {
      modal.hidden = true;
      document.body.style.overflow = "";
    };

    openImgBtn?.addEventListener("click", open);
    openTextBtn?.addEventListener("click", open);
    closeBtn?.addEventListener("click", close);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.hidden) close();
    });
  }

  // 4. Get Started 2-Tab Switcher
  const INSTALL_MODES = {
    global: {
      heading: "Always-on terminal watchdog",
      tag: "RECOMMENDED",
      desc: "Installs the Foxback CLI and Telemetry Cockpit once on your machine. Auto-discovers Claude Code, Codex CLI, Antigravity, Gemini CLI, and Cursor sessions with zero config.",
      meta: "macOS, Windows, Linux · Node 20+ · Zero bytes uploaded",
      codeLabel: "TERMINAL · CLONE & LINK",
      cmd: "git clone https://github.com/Zefa77/foxback.git && cd foxback/desktop && npm install && npm run build && npm link",
      sub: "Then run foxback to open the cockpit, or foxback autostart on to watch on login."
    },
    commands: {
      heading: "Run in the foreground or background",
      tag: "CLI COMMANDS",
      desc: "Open the live Telemetry Cockpit anytime, run silently in the background, test OS pop-ups, or grab the latest Rescue Prompt from any shell.",
      meta: "foxback · foxback start · foxback rescue · foxback export · foxback status · foxback stop",
      codeLabel: "WATCH QUIETLY & AUTO-START ON LOGIN",
      cmd: "foxback start && foxback autostart on",
      sub: "Run foxback test-alert to verify OS pop-ups, or foxback stop to pause watching."
    }
  };

  const installHeading = document.getElementById("install-heading");
  const installTag = document.getElementById("install-tag");
  const installDesc = document.getElementById("install-desc");
  const installMeta = document.getElementById("install-meta");
  const installCodeLabel = document.getElementById("install-code-label");
  const installCmd = document.getElementById("install-cmd");
  const installCmdSub = document.getElementById("install-cmd-sub");
  const installCopyBtn = document.getElementById("install-copy-btn");

  const installBody = document.getElementById("install-body");

  document.querySelectorAll(".install-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".install-tab").forEach((t) => {
        t.classList.remove("is-active");
        t.setAttribute("aria-selected", "false");
      });
      tab.classList.add("is-active");
      tab.setAttribute("aria-selected", "true");
      const data = INSTALL_MODES[tab.dataset.install];
      installHeading.textContent = data.heading;
      installTag.textContent = data.tag;
      installDesc.innerHTML = data.desc;
      installMeta.textContent = data.meta;
      installCodeLabel.textContent = data.codeLabel;
      installCmd.textContent = data.cmd;
      installCmdSub.textContent = data.sub;

      if (installBody) {
        installBody.classList.remove("is-swapping");
        void installBody.offsetWidth;
        installBody.classList.add("is-swapping");
      }
    });
  });

  // 5. Copy Buttons
  function wireCopy(btn, getText, labelEl) {
    btn?.addEventListener("click", async () => {
      const text = getText();
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      if (!labelEl && window.FoxbackMotion?.triggerCopyFeedback) {
        window.FoxbackMotion.triggerCopyFeedback(btn, "Copied");
        return;
      }
      const target = labelEl || btn;
      const orig = target.textContent;
      target.textContent = "Copied!";
      setTimeout(() => {
        target.textContent = orig;
      }, 1500);
    });
  }

  wireCopy(installCopyBtn, () => installCmd.textContent);
  document.querySelectorAll(".inline-copy-btn").forEach((btn) => {
    wireCopy(btn, () => btn.dataset.copy, btn.querySelector(".copy-hint"));
  });

  // 6. Theme Toggle (Dark / Light)
  const themeBtn = document.getElementById("theme-toggle");
  themeBtn?.addEventListener("click", () => {
    const html = document.documentElement;
    const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
    html.setAttribute("data-theme", next);
  });

  // 7. Hero Glow Buttons (Animated Rim Light)
  function wireGlowButtons() {
    const buttons = document.querySelectorAll(".glow-btn");
    if (!buttons.length) return;

    const FRAMES = 163;
    const HOVER_START = 8;
    const TRACKS = {
      white: [[0, 10], [12, 15], [20, 33], [30, 87], [40, 166], [48, 206], [56, 274], [62, 351], [66, 363], [70, 381],
              [80, 513], [88, 567], [96, 630], [104, 689], [110, 707], [124, 716], [140, 722], [152, 727]],
      lead: [[0, 89], [16, 91], [24, 88], [32, 76], [40, 64], [48, 60], [56, 56], [64, 49], [72, 47], [80, 46], [88, 38],
             [96, 26], [110, 30], [140, 42], [148, 46], [152, 62], [156, 80], [160, 90]],
      tint: [[0, 1], [30, 1], [50, 0.85], [54, 0.7], [57, 0.9], [62, 0.5], [68, 0.45], [76, 0.7], [84, 0.22], [94, 0.1],
             [100, 0], [142, 0], [148, 0.3], [154, 0.75], [160, 1]],
      bright: [[0, 0], [14, 0.05], [24, 0.5], [36, 1], [140, 1], [150, 0.6], [158, 0.15], [162, 0]],
    };
    const REST = [
      [0, 1, 0, 0], [0.165, 1, 0, 0], [0.22, 0.8, 0.15, 0], [0.27, 0.62, 0.18, 0], [0.32, 0.48, 0.15, 0.05],
      [0.37, 0.38, 0.15, 0.07], [0.42, 0.28, 0.2, 0.1], [0.47, 0.2, 0.2, 0.1], [0.52, 0.15, 0.2, 0.08],
      [0.62, 0.1, 0.2, 0.05], [0.72, 0.07, 0.17, 0.03], [0.87, 0.03, 0.15, 0.02], [1.03, 0, 0.14, 0.01],
      [1.2, 0, 0.08, 0], [1.32, 0, 0, 0],
    ];
    const BRIGHT = [
      [0, 1.2, 0, 0], [0.31, 1.2, 0, 0], [0.37, 0.85, 0.05, 0.2], [0.42, 0.55, 0.05, 0.45], [0.47, 0.32, 0.15, 0.5],
      [0.52, 0.18, 0.3, 0.45], [0.57, 0.1, 0.4, 0.35], [0.62, 0.06, 0.55, 0.2], [0.67, 0.05, 0.45, 0.12],
      [0.72, 0.06, 0.25, 0.08], [0.77, 0.08, 0.1, 0.03], [0.82, 0.06, 0.07, 0.02], [0.88, 0.04, 0.05, 0],
      [0.99, 0.015, 0.01, 0], [1.07, 0, 0, 0],
    ];
    const TINT = [
      [-1.1, 0, 0, 0], [-0.96, 0, 0.27, 0], [-0.83, 0, 0.6, 0], [-0.69, 0, 0.95, 0], [-0.56, 0, 1, 0],
      [-0.43, 0, 1, 0.12], [-0.36, 0, 0.9, 0.3], [-0.3, 0, 0.5, 0.6], [-0.23, 0, 0.3, 0.8], [-0.165, 0.03, 0.05, 1],
      [0.23, 0.03, 0.05, 1], [0.3, 0, 0.15, 0.8], [0.36, 0, 0.3, 0.6], [0.43, 0, 0.45, 0.35], [0.5, 0, 0.55, 0.22],
      [0.56, 0, 0.45, 0.18], [0.69, 0, 0.37, 0.17], [0.83, 0, 0.33, 0.15], [0.96, 0, 0.17, 0.15], [1.09, 0, 0.17, 0.1],
      [1.36, 0, 0.12, 0.07], [1.62, 0, 0.07, 0.04], [2.15, 0, 0, 0],
    ];

    function periodic(points, lap = 0) {
      const p = [
        ...points.slice(-2).map(([x, y]) => [x - FRAMES, y - lap]),
        ...points,
        ...points.slice(0, 2).map(([x, y]) => [x + FRAMES, y + lap]),
      ];
      const n = p.length;
      const h = p.slice(0, -1).map((q, i) => p[i + 1][0] - q[0]);
      const d = p.slice(0, -1).map((q, i) => (p[i + 1][1] - q[1]) / h[i]);
      const m = p.map((_, i) => {
        if (i === 0) return d[0];
        if (i === n - 1) return d[n - 2];
        if (d[i - 1] * d[i] <= 0) return 0;
        return (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
      });
      return (x) => {
        let i = 0;
        while (i < n - 2 && p[i + 1][0] <= x) i++;
        const t = (x - p[i][0]) / h[i];
        const t2 = t * t;
        const t3 = t2 * t;
        return (
          (2 * t3 - 3 * t2 + 1) * p[i][1] +
          (t3 - 2 * t2 + t) * h[i] * m[i] +
          (-2 * t3 + 3 * t2) * p[i + 1][1] +
          (t3 - t2) * h[i] * m[i + 1]
        );
      };
    }

    const CURVES = {
      white: periodic(TRACKS.white, 720),
      lead: periodic(TRACKS.lead),
      tint: periodic(TRACKS.tint),
      bright: periodic(TRACKS.bright),
    };

    function light(table, d, out, k) {
      if (d <= table[0][0] || d >= table[table.length - 1][0]) return;
      let i = 1;
      while (table[i][0] < d) i++;
      const a = table[i - 1];
      const b = table[i];
      const t = (d - a[0]) / (b[0] - a[0]);
      for (let c = 1; c < 4; c++) out[c - 1] += k * (a[c] + (b[c] - a[c]) * t);
    }

    function pill(w, h) {
      const r = h / 2;
      const L = Math.max(w - h, 0);
      const P = 2 * L + 2 * Math.PI * r;
      function point(s) {
        s = ((s % P) + P) % P;
        if (s < L / 2) return [s, -r];
        s -= L / 2;
        if (s < Math.PI * r) return [L / 2 + r * Math.sin(s / r), -r * Math.cos(s / r)];
        s -= Math.PI * r;
        if (s < L) return [L / 2 - s, r];
        s -= L;
        if (s < Math.PI * r) return [-L / 2 - r * Math.sin(s / r), r * Math.cos(s / r)];
        return [-L / 2 + s - Math.PI * r, -r];
      }
      function along(deg) {
        const lap = Math.floor(deg / 360);
        const th = ((deg - lap * 360) * Math.PI) / 180;
        const dx = Math.sin(th);
        const dy = -Math.cos(th);
        const t = Math.abs(dy) > 1e-9 ? r / Math.abs(dy) : Infinity;
        let s;
        if (Math.abs(t * dx) <= L / 2) {
          const x = t * dx;
          s = dy < 0 ? (x >= 0 ? x : P + x) : L / 2 + Math.PI * r + (L / 2 - x);
        } else {
          const ox = dx > 0 ? L / 2 : -L / 2;
          const k = dx * ox;
          const u = k + Math.sqrt(k * k - ox * ox + r * r);
          const px = u * dx - ox;
          const py = u * dy;
          s = dx > 0 ? L / 2 + r * Math.atan2(px, -py) : 1.5 * L + Math.PI * r + r * Math.atan2(-px, py);
        }
        return s + lap * P;
      }
      return { P, point, along };
    }

    function hex(c, fallback) {
      const m = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec((c || "").trim());
      if (!m) return fallback;
      const v = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
      return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
    }

    function shape(rim, h, f, which) {
      const deg = (t) => CURVES.white(t) + (which ? CURVES.lead(t) : 0);
      const a = deg(f);
      const v = Math.abs(rim.along(deg(f + 0.5)) - rim.along(deg(f - 0.5))) / h;
      const ends = 0.65 + 0.35 * Math.abs(Math.cos((a * Math.PI) / 180));
      return { s: rim.along(a), scale: ends * (1 + 1.6 * v), gain: 1 / (1 + Math.pow(v / 0.5, 4)) };
    }

    function paint(rim, h, f, c1, c2) {
      const clamp = (v) => Math.min(1, Math.max(0, v));
      const bright = clamp(CURVES.bright(f));
      const tint = clamp(CURVES.tint(f));
      const A = shape(rim, h, f, 0);
      const B = shape(rim, h, f, 1);
      const n = Math.ceil(rim.P / (h / 20));
      const wrap = (d) => ((((d + rim.P / 2) % rim.P) + rim.P) % rim.P) - rim.P / 2;
      const colors = [];
      const lit = [];
      const deg = [];
      for (let i = 0; i <= n; i++) {
        const s = (i / n) * rim.P;
        const [x, y] = rim.point(s);
        deg.push(i === n ? 360 : ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360);
        const c = [0, 0, 0];
        const dA = Math.abs(wrap(s - A.s)) / (h * A.scale);
        light(REST, dA, c, (1 - bright) * A.gain);
        light(BRIGHT, dA, c, bright * A.gain);
        light(TINT, wrap(s - B.s) / (h * B.scale), c, tint * B.gain);
        const rgb = [0, 1, 2].map((k) => Math.min(255, 255 * c[0] + c1[k] * c[1] + c2[k] * c[2]));
        const a = Math.max(...rgb) / 255;
        lit.push(a > 0.004);
        colors.push(a > 0.004 ? `rgb(${rgb.map((v) => Math.round(v / a)).join(" ")} / ${a.toFixed(3)})` : "transparent");
      }
      const stops = [];
      for (let i = 0; i <= n; i++) {
        if (i === 0 || i === n || lit[i] || lit[i - 1] || lit[i + 1]) {
          stops.push(`${colors[i]} ${deg[i].toFixed(2)}deg`);
        }
      }
      return `conic-gradient(${stops.join(",")})`;
    }

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

    buttons.forEach((el) => {
      const trigger = el.dataset.glowTrigger || "always";
      const duration = Math.max(parseFloat(el.dataset.glowDuration) || 5.4, 0.5);
      const rawColors = (el.dataset.glowColors || "#ff4d2e,#ffc23d").split(",");
      const tints = [hex(rawColors[0], [255, 77, 46]), hex(rawColors[1], [255, 194, 61])];
      const fps = FRAMES / duration;

      let rim = pill(1, 1);
      let h = 1;
      let frame = 0;
      let from = 0;
      let start = 0;
      let raf = 0;
      let hovered = false;
      let visible = true;
      let stopAt = Infinity;

      const draw = () => el.style.setProperty("--glow-arcs", paint(rim, h, frame % FRAMES, tints[0], tints[1]));

      function tick(now) {
        raf = 0;
        frame = from + (now - start) * 0.001 * fps;
        if (frame >= stopAt) {
          frame = 0;
          stopAt = Infinity;
          draw();
          return;
        }
        draw();
        raf = requestAnimationFrame(tick);
      }

      function sync() {
        const still = motion.matches || document.hidden;
        const play = !still && visible && (trigger === "always" || hovered || stopAt < Infinity);
        if (motion.matches) frame = 0;
        if (play && !raf) {
          from = frame;
          start = performance.now();
          raf = requestAnimationFrame(tick);
        }
        if (!play && raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
        if (!raf) draw();
      }

      const enter = () => {
        hovered = true;
        if (trigger === "hover" && frame % FRAMES === 0) frame = HOVER_START;
        stopAt = Infinity;
        sync();
      };
      const leave = () => {
        hovered = el.matches(":hover") || el.matches(":focus-visible");
        if (!hovered && trigger === "hover" && raf) stopAt = Math.ceil(frame / FRAMES) * FRAMES;
        sync();
      };
      const resize = () => {
        h = el.offsetHeight || 1;
        rim = pill(el.offsetWidth || 1, h);
        if (!raf) draw();
      };

      el.addEventListener("pointerenter", enter);
      el.addEventListener("pointerleave", leave);
      el.addEventListener("focus", enter);
      el.addEventListener("blur", leave);
      motion.addEventListener("change", sync);
      document.addEventListener("visibilitychange", sync);
      new ResizeObserver(resize).observe(el);
      new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        sync();
      }).observe(el);

      resize();
      sync();
    });
  }

  // Init
  startHeroWaveCanvas();
  startAiSiSwap();
  wireLightbox();
  wireGlowButtons();
})();
