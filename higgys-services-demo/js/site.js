/* Higgy's Services demo. Quote form validates in the browser only and does not submit anywhere. */
(function () {
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

  const grid = $("#serviceGrid");
  const cards = $$(".service-card", grid);
  const search = $("#serviceSearch");
  const count = $("#resultCount");
  const select = $("#serviceSelect");
  let filter = "all";

  function render() {
    const q = (search.value || "").trim().toLowerCase();
    let shown = 0;
    cards.forEach((card) => {
      const groupOk = filter === "all" || card.dataset.group === filter;
      const text = card.textContent.toLowerCase();
      const match = groupOk && (!q || text.includes(q));
      card.hidden = !match;
      if (match) shown += 1;
    });
    count.textContent = shown === 1 ? "1 service" : shown + " services";
  }

  render();
  search.addEventListener("input", render);
  $$(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      filter = chip.dataset.filter;
      $$(".chip").forEach((c) => {
        const on = c === chip;
        c.classList.toggle("is-on", on);
        c.setAttribute("aria-pressed", String(on));
      });
      render();
    });
  });

  grid.addEventListener("click", (e) => {
    const link = e.target.closest(".service-cta");
    if (!link) return;
    const card = link.closest(".service-card");
    if (card && select) select.value = card.dataset.name;
  });

  const menuBtn = $("[data-menu]");
  const nav = $("#site-nav");
  menuBtn.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });
  nav.addEventListener("click", (e) => {
    if (e.target.matches("a")) {
      nav.classList.remove("open");
      menuBtn.setAttribute("aria-expanded", "false");
    }
  });

  const heroVideo = $(".hero-video");
  const heroMedia = $(".hero-media");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection || {};
  const saveData = Boolean(conn.saveData) || /(^|-)2g$/.test(conn.effectiveType || "");
  if (heroVideo) {
    heroVideo.muted = true;
    heroVideo.defaultMuted = true;
    heroVideo.playsInline = true;
    heroVideo.setAttribute("muted", "");
    heroVideo.setAttribute("playsinline", "");
    if (reduce || saveData) {
      heroVideo.removeAttribute("autoplay");
      heroVideo.pause();
      if (heroMedia) heroMedia.classList.add("is-fallback");
    } else {
      const play = () => heroVideo.play().catch(() => {
        if (heroMedia) heroMedia.classList.add("is-fallback");
      });
      heroVideo.addEventListener("playing", () => {
        const fallback = $(".hero-fallback");
        if (fallback) fallback.style.opacity = "0";
      });
      play();
      document.addEventListener("visibilitychange", () => { if (!document.hidden) play(); });
    }
  }

  const promo = $("#promoVideo");
  const playBtn = $("#playPromo");
  playBtn.addEventListener("click", () => {
    promo.muted = false;
    promo.play().then(() => { playBtn.hidden = true; }).catch(() => {});
  });
  promo.addEventListener("play", () => { playBtn.hidden = true; });
  promo.addEventListener("ended", () => { playBtn.hidden = false; });

  const stage = $("[data-mascot]");
  const pupils = $$(".pupil");
  if (stage && !reduce) {
    window.addEventListener("pointermove", (e) => {
      const rect = stage.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 180));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 180));
      stage.style.transform = `translateY(0) rotateX(${(-dy * 6).toFixed(2)}deg) rotateY(${(dx * 8).toFixed(2)}deg)`;
      pupils.forEach((p) => {
        p.style.transform = `translate(${(dx * 4).toFixed(1)}px, ${(dy * 3).toFixed(1)}px)`;
      });
    }, { passive: true });
  }

  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in");
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  $$(".reveal").forEach((el) => io.observe(el));

  const form = $("#quoteForm");
  const thanks = $("#thanks");
  const error = $("#formError");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const phone = String(data.get("phone") || "").trim();
    const email = String(data.get("email") || "").trim();
    const address = String(data.get("address") || "").trim();
    const service = String(data.get("service") || "").trim();
    const message = String(data.get("message") || "").trim();
    const digits = phone.replace(/\D/g, "");
    if (!name || !phone || !address || !service || !message) {
      error.hidden = false;
      error.textContent = "Please fill in name, phone, address, service, and message.";
      return;
    }
    if (digits.length < 10) {
      error.hidden = false;
      error.textContent = "Please enter a phone number with at least 10 digits.";
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      error.hidden = false;
      error.textContent = "Please enter a valid email, or leave email blank.";
      return;
    }
    error.hidden = true;
    form.hidden = true;
    thanks.hidden = false;
  });
  $("#resetForm").addEventListener("click", () => {
    form.reset();
    form.hidden = false;
    thanks.hidden = true;
  });

  if (location.hash) {
    const target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
  }
})();
