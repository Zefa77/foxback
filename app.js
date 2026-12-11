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
      meta: "macOS, Windows, Linux · Node 18+ · Zero bytes uploaded",
      codeLabel: "TERMINAL · ONE COMMAND",
      cmd: "npm install -g foxback",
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

  // Init
  startHeroWaveCanvas();
  startAiSiSwap();
  wireLightbox();
})();
