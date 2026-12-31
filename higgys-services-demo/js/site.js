/* Higgy's Services demo. Quote form validates in the browser only and does not submit anywhere. */
(function () {
  const SERVICES = [
    { group: "cleaning", label: "Cleaning", name: "Residential cleaning", blurb: "Homes cleaned with care, from routine upkeep to a deeper reset." },
    { group: "cleaning", label: "Cleaning", name: "Commercial cleaning", blurb: "Offices, shops, and workspaces kept clean and ready for the day." },
    { group: "cleaning", label: "Cleaning", name: "Specialized care cleaning for cancer patients", blurb: "Compassionate cleaning that helps keep a home safe and calm during treatment." },
    { group: "cleaning", label: "Cleaning", name: "Cottage cleaning", blurb: "Spring openings, fall closings, and guest-ready rental turnovers." },
    { group: "cleaning", label: "Cleaning", name: "Landlord turnover service", blurb: "Rentals turned around between tenants so the next stay starts clean." },
    { group: "cleaning", label: "Cleaning", name: "Post-construction cleanup", blurb: "Dust, debris, and leftover mess cleared after the work is done." },
    { group: "cleaning", label: "Cleaning", name: "Window cleaning", blurb: "Glass cleaned so rooms feel brighter inside and out." },
    { group: "cleaning", label: "Cleaning", name: "Vehicle detailing", blurb: "Interior and exterior detailing for a cleaner ride." },
    { group: "restoration", label: "Restoration", name: "Mould remediation", blurb: "Contained cleanup of mould so the space can be made safe again." },
    { group: "restoration", label: "Restoration", name: "Asbestos-containing material removal", blurb: "Controlled removal of asbestos-containing materials." },
    { group: "restoration", label: "Restoration", name: "Water damage restoration", blurb: "Extraction and drying after floods, leaks, and water intrusion." },
    { group: "restoration", label: "Restoration", name: "Stainage and surface sanitation", blurb: "Deep cleaning for stubborn stains and contaminated surfaces." },
    { group: "restoration", label: "Restoration", name: "Odour removal and deodorization", blurb: "Odours treated at the source so the space smells clean again." },
    { group: "restoration", label: "Restoration", name: "Attic insulation removal", blurb: "Old or contaminated attic insulation removed and the space cleaned." },
    { group: "restoration", label: "Restoration", name: "Pest control and bug removal", blurb: "Arranged through licensed partners, with cleanup support after." },
    { group: "restoration", label: "Restoration", name: "Crime scene cleanup", blurb: "Discreet, technical cleanup after a scene is released." },
    { group: "restoration", label: "Restoration", name: "Unattended death and biohazard remediation", blurb: "Respectful biohazard cleanup that restores a safe property." },
    { group: "flooring", label: "Flooring", name: "Floor grinding and surface prep", blurb: "Concrete ground and prepped for the next finish." },
    { group: "flooring", label: "Flooring", name: "Priming and base coating", blurb: "Primer and base coats, including mold-resistant options where they fit." },
    { group: "flooring", label: "Flooring", name: "Click flooring", blurb: "Click flooring installed on a properly prepared surface." },
    { group: "cleanouts", label: "Cleanouts", name: "Junk removal", blurb: "The bin is arranged and loaded for you." },
    { group: "cleanouts", label: "Cleanouts", name: "Estate cleanouts", blurb: "Full-property cleanouts handled with care." },
    { group: "cleanouts", label: "Cleanouts", name: "Hoarding cleanup", blurb: "Patient, thorough cleanup of heavily cluttered homes." },
    { group: "property", label: "Property", name: "Dryer vent cleaning", blurb: "Vents cleared to cut lint buildup and fire risk." },
    { group: "property", label: "Property", name: "Gutter cleaning", blurb: "Gutters cleared so water can drain the way it should." },
    { group: "property", label: "Property", name: "Power washing", blurb: "Exterior surfaces washed clean." },
    { group: "property", label: "Property", name: "Pet waste yard cleanup", blurb: "Yards cleared of pet waste." },
    { group: "property", label: "Property", name: "Lawn cutting and weed eating", blurb: "Lawns cut and edges trimmed." },
    { group: "property", label: "Property", name: "Garden weeding and bed care", blurb: "Beds weeded and kept tidy." },
    { group: "property", label: "Property", name: "General lawn and garden maintenance", blurb: "Ongoing outdoor care through the season." },
    { group: "property", label: "Property", name: "Lawn and garden care package", blurb: "A bundled lawn and garden visit for the whole yard." },
    { group: "property", label: "Property", name: "Snow removal", blurb: "Snow cleared so driveways and walks stay usable." }
  ];

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

  const grid = $("#serviceGrid");
  const search = $("#serviceSearch");
  const count = $("#resultCount");
  const select = $("#serviceSelect");
  let filter = "all";

  SERVICES.forEach((svc) => {
    const opt = document.createElement("option");
    opt.value = svc.name;
    opt.textContent = svc.name;
    select.appendChild(opt);
  });

  function render() {
    const q = (search.value || "").trim().toLowerCase();
    const items = SERVICES.filter((svc) => {
      const groupOk = filter === "all" || svc.group === filter;
      const text = (svc.name + " " + svc.blurb + " " + svc.label).toLowerCase();
      return groupOk && (!q || text.includes(q));
    });
    grid.innerHTML = items.map((svc) => `
      <article class="service-card" data-group="${svc.group}">
        <span class="tag">${svc.label}</span>
        <h3>${svc.name}</h3>
        <p>${svc.blurb}</p>
        <button type="button" data-pick="${svc.name}">Request this service</button>
      </article>
    `).join("");
    count.textContent = items.length === 1 ? "1 service" : items.length + " services";
  }

  render();
  search.addEventListener("input", render);
  $$(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      filter = chip.dataset.filter;
      $$(".chip").forEach((c) => c.classList.toggle("is-on", c === chip));
      render();
    });
  });

  grid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-pick]");
    if (!btn) return;
    select.value = btn.dataset.pick;
    document.getElementById("contact").scrollIntoView({ behavior: "smooth" });
    select.focus();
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
  if (heroVideo) {
    heroVideo.muted = true;
    heroVideo.playsInline = true;
    const play = () => heroVideo.play().catch(() => {});
    play();
    document.addEventListener("visibilitychange", () => { if (!document.hidden) play(); });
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
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
    error.hidden = true;
    form.hidden = true;
    thanks.hidden = false;
  });
  $("#resetForm").addEventListener("click", () => {
    form.reset();
    form.hidden = false;
    thanks.hidden = true;
  });
})();
