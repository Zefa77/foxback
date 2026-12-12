/* ==========================================================================
   Foxback — Shared Motion Layer (Spotlight, Scroll Progress, Reveals,
   Typewriter Labels, and Animated Copy Checkmarks)
   ========================================================================== */

(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 1. Navbar Scroll Progress Bar
  function initNavProgress() {
    if (reducedMotion) return;
    const header = document.querySelector(".site-header");
    if (!header) return;

    const bar = document.createElement("div");
    bar.className = "nav-progress";
    bar.setAttribute("aria-hidden", "true");
    header.appendChild(bar);

    let ticking = false;
    function update() {
      ticking = false;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      bar.style.transform = `scaleX(${ratio})`;
    }

    function onScroll() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
  }

  // 2. Cursor Spotlight over Dot Grids
  function initCursorSpotlight() {
    if (reducedMotion) return;

    const spot = document.createElement("div");
    spot.className = "fx-spotlight";
    spot.setAttribute("aria-hidden", "true");
    document.body.prepend(spot);

    let rafId = 0;
    let nextX = -999;
    let nextY = -999;

    function flush() {
      rafId = 0;
      spot.style.setProperty("--spot-x", `${nextX}px`);
      spot.style.setProperty("--spot-y", `${nextY}px`);
    }

    window.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType === "touch") return;
        nextX = e.clientX;
        nextY = e.clientY;
        if (!spot.classList.contains("is-active")) {
          spot.classList.add("is-active");
        }
        if (!rafId) {
          rafId = requestAnimationFrame(flush);
        }
      },
      { passive: true }
    );

    document.documentElement.addEventListener("pointerleave", () => {
      spot.classList.remove("is-active");
    });
  }

  // 3. Scroll-Triggered Fade & Rise Reveals
  function initScrollReveals() {
    const nodes = Array.from(document.querySelectorAll("[data-reveal]"));
    if (!nodes.length || reducedMotion || typeof IntersectionObserver === "undefined") {
      return;
    }

    document.documentElement.classList.add("fx-anim-ready");

    nodes.forEach((el) => {
      const delay = el.getAttribute("data-reveal-delay");
      if (delay) {
        el.style.setProperty("--reveal-delay", `${delay}ms`);
      }
    });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
    );

    nodes.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        // Reveal elements already in view on initial load cleanly
        requestAnimationFrame(() => el.classList.add("is-visible"));
      } else {
        observer.observe(el);
      }
    });
  }

  // 4. Typewriter Section Labels
  function initTypewriters() {
    const nodes = Array.from(document.querySelectorAll("[data-typewriter]"));
    if (!nodes.length || reducedMotion || typeof IntersectionObserver === "undefined") {
      return;
    }

    function runTypewriter(el) {
      const fullText = el.getAttribute("data-typewriter-text") || el.textContent.trim();
      if (!fullText) return;

      el.setAttribute("aria-label", fullText);
      el.innerHTML = "";

      const wrap = document.createElement("span");
      wrap.className = "fx-type-wrap";

      const ghost = document.createElement("span");
      ghost.className = "fx-type-ghost";
      ghost.setAttribute("aria-hidden", "true");
      ghost.textContent = fullText;

      const live = document.createElement("span");
      live.className = "fx-type-live";
      live.setAttribute("aria-hidden", "true");

      const textNode = document.createTextNode("");
      const caret = document.createElement("span");
      caret.className = "fx-type-caret";

      live.appendChild(textNode);
      live.appendChild(caret);
      wrap.appendChild(ghost);
      wrap.appendChild(live);
      el.appendChild(wrap);

      let i = 0;
      const timer = setInterval(() => {
        i += 1;
        textNode.nodeValue = fullText.slice(0, i);
        if (i >= fullText.length) {
          clearInterval(timer);
          caret.classList.add("is-done");
        }
      }, 30);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            observer.unobserve(entry.target);
            runTypewriter(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.1 }
    );

    nodes.forEach((el) => {
      el.setAttribute("data-typewriter-text", el.textContent.trim());
      observer.observe(el);
    });
  }

  // 5. Shared Animated Copy Checkmark Helper
  const CHECK_SVG =
    '<svg class="fx-check-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline class="fx-check-path" points="20 6 9 17 4 12"/></svg>';

  window.FoxbackMotion = {
    triggerCopyFeedback(btn, doneText = "COPIED") {
      if (!btn) return;
      if (!btn.dataset.origHtml) {
        btn.dataset.origHtml = btn.innerHTML;
      }
      if (btn._copyTimer) {
        clearTimeout(btn._copyTimer);
      }

      btn.classList.add("is-copied");
      btn.innerHTML = `${CHECK_SVG}<span class="copy-label">${doneText}</span>`;

      btn._copyTimer = setTimeout(() => {
        btn.classList.remove("is-copied");
        btn.innerHTML = btn.dataset.origHtml;
        btn._copyTimer = null;
      }, 1800);
    }
  };

  initNavProgress();
  initCursorSpotlight();
  initScrollReveals();
  initTypewriters();
})();
