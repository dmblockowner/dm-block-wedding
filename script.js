/* Public website behaviour: business details, menu, gallery, lightbox, enquiry form. */
(function () {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const PAGE_SIZE = 12;

  const isFilled = (value) => Boolean(value) && !value.includes("[");
  const whatsappNumber = isFilled(STUDIO.whatsapp) ? STUDIO.whatsapp.replace(/\D/g, "") : "";

  /* ---------- 1. Business details from supabase-config.js ---------- */
  function applyStudioDetails() {
    $$("[data-studio]").forEach((el) => {
      el.textContent = STUDIO[el.dataset.studio];
    });

    let instagram = "";
    if (isFilled(STUDIO.instagram)) {
      const value = STUDIO.instagram.trim();
      if (/^https?:\/\//i.test(value)) instagram = value;
      else if (/instagram\.com/i.test(value)) instagram = "https://" + value;
      else instagram = "https://www.instagram.com/" + value.replace(/^@/, "");
    }

    const links = {
      phone: isFilled(STUDIO.phone) ? "tel:" + STUDIO.phone.replace(/[^\d+]/g, "") : "",
      email: isFilled(STUDIO.email) ? "mailto:" + STUDIO.email.trim() : "",
      whatsapp: whatsappNumber ? "https://wa.me/" + whatsappNumber : "",
      instagram: instagram
    };
    $$("[data-link]").forEach((el) => {
      if (links[el.dataset.link]) el.href = links[el.dataset.link];
    });

    document.title = STUDIO.name + " | Wedding Photography";
    $("#year").textContent = new Date().getFullYear();
  }

  /* ---------- 2. Navbar ---------- */
  function setupNav() {
    const toggle = $(".menu-toggle");
    const menu = $("#navLinks");
    const setOpen = (open) => {
      menu.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
    };

    toggle.addEventListener("click", () => setOpen(!menu.classList.contains("open")));
    menu.addEventListener("click", (event) => {
      if (event.target.closest("a")) setOpen(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menu.classList.contains("open")) {
        setOpen(false);
        toggle.focus();
      }
    });
    document.addEventListener("click", (event) => {
      if (!event.target.closest(".navbar")) setOpen(false);
    });

    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        menu.querySelectorAll("a").forEach((a) => {
          const active = a.getAttribute("href") === "#" + entry.target.id;
          a.classList.toggle("active", active);
          if (active) a.setAttribute("aria-current", "true");
          else a.removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    $$("main > section").forEach((section) => observer.observe(section));
  }

  /* ---------- 3. Fade in on scroll ---------- */
  function setupReveal() {
    const items = $$(".reveal");
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("visible"));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08 });
    items.forEach((el) => observer.observe(el));
  }

  /* ---------- 4. Gallery ---------- */
  const grid = $("#galleryGrid");
  const statusEl = $("#galleryStatus");
  const moreBtn = $("#moreBtn");
  let photos = [];
  let filtered = [];
  let activeCategory = "All";
  let shown = PAGE_SIZE;
  let loaded = false;

  function buildFilters() {
    ["All", ...CATEGORIES].forEach((category) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chip";
      button.textContent = category;
      button.dataset.category = category;
      button.setAttribute("aria-pressed", String(category === activeCategory));
      button.addEventListener("click", () => setCategory(category));
      $("#filters").appendChild(button);
    });
  }

  function setCategory(category) {
    activeCategory = category;
    shown = PAGE_SIZE;
    $$(".chip").forEach((chip) => {
      chip.setAttribute("aria-pressed", String(chip.dataset.category === category));
    });
    if (loaded) renderGallery();
  }

  function altText(photo) {
    return photo.title || photo.category + " photograph";
  }

  function createTile(photo, index) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "tile";
    tile.setAttribute("aria-label", "Open " + altText(photo));

    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = altText(photo);
    img.addEventListener("error", () => { img.src = photo.image_url; }, { once: true });
    img.src = thumbUrlFor(photo.image_url);
    tile.appendChild(img);

    if (photo.title) {
      const caption = document.createElement("span");
      caption.textContent = photo.title;
      tile.appendChild(caption);
    }
    tile.addEventListener("click", () => openLightbox(index));
    return tile;
  }

  function renderGallery() {
    filtered = activeCategory === "All" ? photos : photos.filter((p) => p.category === activeCategory);
    grid.textContent = "";
    filtered.slice(0, shown).forEach((photo, i) => grid.appendChild(createTile(photo, i)));
    moreBtn.hidden = filtered.length <= shown;

    if (filtered.length) statusEl.textContent = "";
    else if (activeCategory === "All") statusEl.textContent = "New photos are coming soon.";
    else statusEl.textContent = "No " + activeCategory.toLowerCase() + " photos yet. Try another category.";
  }

  moreBtn.addEventListener("click", () => {
    const firstNew = shown;
    shown += PAGE_SIZE;
    renderGallery();
    if (grid.children[firstNew]) grid.children[firstNew].focus({ preventScroll: true });
  });

  async function loadPhotos() {
    const db = createSupabaseClient();
    if (!db) {
      console.warn(supabaseProblem());
      statusEl.textContent = "The gallery is not connected yet.";
      return;
    }
    statusEl.textContent = "Loading photos…";
    const { data, error } = await db
      .from("photos")
      .select("id, title, category, image_url, created_at")
      .order("created_at", { ascending: false })
      .limit(1000);

    if (error) {
      console.error(error);
      statusEl.textContent = "Photos could not be loaded. Please refresh the page.";
      return;
    }
    photos = data;
    loaded = true;
    renderGallery();
  }

  /* ---------- 5. Lightbox ---------- */
  const lightbox = $("#lightbox");
  const lbImage = $("#lbImage");
  const lbCaption = $("#lbCaption");
  let current = 0;
  let opener = null;
  let touchX = null;

  function showPhoto(index) {
    current = (index + filtered.length) % filtered.length;
    const photo = filtered[current];
    lbImage.src = photo.image_url;
    lbImage.alt = altText(photo);
    lbCaption.textContent =
      (photo.title ? photo.title + ", " : "") + photo.category + " (" + (current + 1) + " of " + filtered.length + ")";
  }

  function openLightbox(index) {
    opener = document.activeElement;
    showPhoto(index);
    lightbox.showModal();
    document.documentElement.classList.add("no-scroll");
  }

  function setupLightbox() {
    lightbox.querySelector(".lb-close").addEventListener("click", () => lightbox.close());
    lightbox.querySelector(".lb-prev").addEventListener("click", () => showPhoto(current - 1));
    lightbox.querySelector(".lb-next").addEventListener("click", () => showPhoto(current + 1));

    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox) lightbox.close(); // click on the dark area
    });
    lightbox.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") showPhoto(current - 1);
      if (event.key === "ArrowRight") showPhoto(current + 1);
    });
    lightbox.addEventListener("close", () => {
      document.documentElement.classList.remove("no-scroll");
      lbImage.removeAttribute("src");
      if (opener) opener.focus({ preventScroll: true });
    });
    lightbox.addEventListener("touchstart", (event) => {
      touchX = event.touches.length === 1 ? event.touches[0].clientX : null;
    }, { passive: true });
    lightbox.addEventListener("touchend", (event) => {
      if (touchX === null) return;
      const distance = event.changedTouches[0].clientX - touchX;
      if (Math.abs(distance) > 50) showPhoto(current + (distance < 0 ? 1 : -1));
      touchX = null;
    }, { passive: true });
  }

  /* ---------- 6. Enquiry form to WhatsApp ---------- */
  function setupForm() {
    const form = $("#enquiryForm");
    const status = $("#formStatus");
    const now = new Date();
    $("#fDate").min = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!whatsappNumber) {
        status.textContent = "WhatsApp is not set up yet. Please call or email us.";
        return;
      }
      const data = new FormData(form);
      const value = (name) => String(data.get(name) || "").trim();
      const date = value("date")
        ? new Date(value("date") + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
        : "Not fixed yet";

      const message = [
        "Hello " + STUDIO.name + ", I would like to enquire about a booking.",
        "",
        "Name: " + value("name"),
        "Phone: " + value("phone"),
        "Occasion: " + value("event"),
        "Date: " + date,
        "Venue or city: " + (value("venue") || "Not decided yet"),
        value("message") ? "Message: " + value("message") : ""
      ].join("\n").trim();

      const url = "https://wa.me/" + whatsappNumber + "?text=" + encodeURIComponent(message);
      window.open(url, "_blank", "noopener");

      status.textContent = "Press send in WhatsApp to finish. Did it not open? ";
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Open WhatsApp";
      status.appendChild(link);
    });

    $$("[data-package]").forEach((button) => {
      button.addEventListener("click", () => {
        $("#fMessage").value = "I am interested in the " + button.dataset.package + " package.";
        $("#contact").scrollIntoView();
        $("#fName").focus({ preventScroll: true });
      });
    });
  }

  function setupServiceButtons() {
    $$("[data-show]").forEach((button) => {
      button.addEventListener("click", () => {
        setCategory(button.dataset.show);
        $("#gallery").scrollIntoView();
      });
    });
  }

  applyStudioDetails();
  setupNav();
  setupReveal();
  buildFilters();
  setupLightbox();
  setupForm();
  setupServiceButtons();
  window.siteReady = true;
  loadPhotos();
})();
