/* Admin page: login, upload up to 10 photos, list and delete, logout. */
(function () {
  "use strict";

  const MAX_FILES = 10;
  const MAX_EDGE = 2000;      // longest side of the saved photo
  const THUMB_EDGE = 700;     // longest side of the gallery preview
  const MAX_INPUT_MB = 40;
  const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

  const $ = (selector) => document.querySelector(selector);
  const views = ["#loading", "#setupNotice", "#loginView", "#dashboard"].map($);
  const show = (selector) => views.forEach((view) => { view.hidden = !view.matches(selector); });

  const problem = supabaseProblem();
  if (problem) {
    $("#setupNotice").textContent = problem;
    show("#setupNotice");
    return;
  }
  const db = createSupabaseClient();

  let queue = [];
  let library = [];
  let uploading = false;
  let currentUserId = null;

  function setMessage(element, text, type) {
    element.textContent = text;
    element.className = "msg" + (type ? " msg-" + type : "");
  }

  /* ---------- Login and logout ---------- */

  function showLoggedOut() {
    currentUserId = null;
    clearQueue();
    library = [];
    $("#library").textContent = "";
    $("#userEmail").textContent = "";
    $("#logoutBtn").hidden = true;
    show("#loginView");
  }

  async function handleSession(session) {
    if (!session) return showLoggedOut();
    if (session.user.id === currentUserId) return; // token refresh, nothing to do
    currentUserId = session.user.id;

    // Only people listed in the "admins" table get the controls.
    const { data, error } = await db
      .from("admins")
      .select("user_id")
      .eq("user_id", session.user.id)
      .maybeSingle();

    if (error || !data) {
      const reason = error
        ? "Could not check admin access: " + error.message + ". Have you run setup.sql?"
        : "This account is not an admin. Add it to the admins table (see setup.sql, step 6).";
      await db.auth.signOut();
      showLoggedOut();
      setMessage($("#loginMsg"), reason, "error");
      return;
    }

    setMessage($("#loginMsg"), "", "error");
    $("#userEmail").textContent = session.user.email;
    $("#logoutBtn").hidden = false;
    show("#dashboard");
    loadLibrary();
  }

  // setTimeout avoids calling Supabase from inside its own auth callback.
  db.auth.onAuthStateChange((event, session) => {
    setTimeout(() => handleSession(session), 0);
  });

  $("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = $("#loginBtn");
    button.disabled = true;
    button.textContent = "Logging in…";
    setMessage($("#loginMsg"), "", "error");

    const { error } = await db.auth.signInWithPassword({
      email: $("#email").value.trim(),
      password: $("#password").value
    });

    button.disabled = false;
    button.textContent = "Log in";
    if (error) {
      const wrong = /invalid login credentials/i.test(error.message);
      setMessage($("#loginMsg"), wrong ? "Email or password is wrong." : error.message, "error");
    } else {
      $("#password").value = "";
    }
  });

  $("#logoutBtn").addEventListener("click", async () => {
    if (uploading && !confirm("Photos are still uploading. Log out anyway?")) return;
    await db.auth.signOut();
  });

  /* ---------- Choosing files ---------- */

  function categorySelect(selected) {
    const select = document.createElement("select");
    CATEGORIES.forEach((category) => select.add(new Option(category, category)));
    if (selected) select.value = selected;
    return select;
  }

  CATEGORIES.forEach((category) => {
    $("#bulkCategory").add(new Option(category, category));
    $("#libraryFilter").add(new Option(category, category));
  });

  $("#bulkCategory").addEventListener("change", (event) => {
    queue.filter((item) => item.status !== "done").forEach((item) => {
      item.category.value = event.target.value;
    });
  });

  function removeItem(item) {
    URL.revokeObjectURL(item.previewUrl);
    item.row.remove();
    queue = queue.filter((other) => other !== item);
    updateButtons();
  }

  function clearQueue() {
    queue.slice().forEach(removeItem);
    setMessage($("#uploadMsg"), "");
    $("#overall").hidden = true;
  }

  function addToQueue(file) {
    const item = { file, status: "ready", previewUrl: URL.createObjectURL(file) };
    item.row = document.createElement("li");

    const img = document.createElement("img");
    img.src = item.previewUrl;
    img.alt = "Preview of " + file.name;

    item.title = document.createElement("input");
    item.title.type = "text";
    item.title.className = "item-title";
    item.title.placeholder = "Title (optional)";
    item.title.maxLength = 120;
    item.title.setAttribute("aria-label", "Title for " + file.name);

    item.category = categorySelect($("#bulkCategory").value);
    item.category.className = "item-category";
    item.category.setAttribute("aria-label", "Category for " + file.name);

    item.removeBtn = document.createElement("button");
    item.removeBtn.type = "button";
    item.removeBtn.className = "remove";
    item.removeBtn.textContent = "×";
    item.removeBtn.setAttribute("aria-label", "Remove " + file.name);
    item.removeBtn.addEventListener("click", () => removeItem(item));

    const state = document.createElement("div");
    state.className = "item-state";
    item.progress = document.createElement("progress");
    item.progress.max = 100;
    item.progress.value = 0;
    item.label = document.createElement("span");
    item.label.textContent = "Ready";
    state.append(item.progress, item.label);

    item.row.append(img, item.title, item.category, item.removeBtn, state);
    $("#queue").appendChild(item.row);
    queue.push(item);
  }

  function addFiles(fileList) {
    if (uploading) return;
    queue.filter((item) => item.status === "done").forEach(removeItem);

    const problems = [];
    let leftOut = 0;
    Array.from(fileList).forEach((file) => {
      if (!ALLOWED.includes(file.type)) problems.push(file.name + ": use a JPG, PNG or WebP file.");
      else if (file.size > MAX_INPUT_MB * 1024 * 1024) problems.push(file.name + ": larger than " + MAX_INPUT_MB + " MB.");
      else if (queue.length >= MAX_FILES) leftOut++;
      else addToQueue(file);
    });
    if (leftOut) problems.push("Only " + MAX_FILES + " photos at a time. " + leftOut + " left out.");

    setMessage($("#uploadMsg"), problems.join("\n"), "error");
    $("#overall").hidden = true;
    updateButtons();
  }

  function updateButtons() {
    const waiting = queue.filter((item) => item.status !== "done").length;
    $("#uploadBtn").disabled = uploading || !waiting;
    $("#uploadBtn").textContent = uploading
      ? "Uploading…"
      : waiting ? "Upload " + waiting + (waiting === 1 ? " photo" : " photos") : "Upload photos";
    $("#clearBtn").disabled = uploading || !queue.length;
    $("#fileInput").disabled = uploading;
    $("#bulkCategory").disabled = uploading;
    $("#dropzone").classList.toggle("busy", uploading);
  }

  $("#fileInput").addEventListener("change", (event) => {
    addFiles(event.target.files);
    event.target.value = ""; // lets you pick the same file again
  });

  const dropzone = $("#dropzone");
  ["dragenter", "dragover"].forEach((type) => dropzone.addEventListener(type, (event) => {
    event.preventDefault();
    dropzone.classList.add("over");
  }));
  ["dragleave", "drop"].forEach((type) => dropzone.addEventListener(type, () => {
    dropzone.classList.remove("over");
  }));
  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    addFiles(event.dataTransfer.files);
  });
  // Stop the browser opening a photo that is dropped just outside the box.
  ["dragover", "drop"].forEach((type) => window.addEventListener(type, (event) => event.preventDefault()));

  $("#clearBtn").addEventListener("click", clearQueue);

  /* ---------- Resizing ---------- */

  async function decodeImage(file) {
    if (window.createImageBitmap) {
      try {
        return await createImageBitmap(file, { imageOrientation: "from-image" });
      } catch (error) {
        // fall back to the <img> method below
      }
    }
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This image could not be opened.")); };
      img.src = url;
    });
  }

  function drawScaled(source, maxEdge) {
    const width = source.naturalWidth || source.width;
    const height = source.naturalHeight || source.height;
    const scale = Math.min(1, maxEdge / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#fff"; // transparent PNG areas become white, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  function toBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("This image could not be resized."))),
        type,
        quality
      );
    });
  }

  /* WebP is smaller; browsers that cannot create it (some iPhones) use JPEG.
     Redrawing the photo also removes hidden data such as GPS location. */
  async function prepareImages(file) {
    const source = await decodeImage(file);
    const fullCanvas = drawScaled(source, MAX_EDGE);
    if (source.close) source.close();
    const thumbCanvas = drawScaled(fullCanvas, THUMB_EDGE);

    const webp = fullCanvas.toDataURL("image/webp").startsWith("data:image/webp");
    const type = webp ? "image/webp" : "image/jpeg";
    return {
      full: await toBlob(fullCanvas, type, 0.86),
      thumb: await toBlob(thumbCanvas, type, 0.8),
      extension: webp ? "webp" : "jpg"
    };
  }

  /* ---------- Uploading ---------- */

  /* XMLHttpRequest is used because it can report upload progress. */
  async function putFile(path, blob, onProgress) {
    const { data } = await db.auth.getSession();
    if (!data.session) throw new Error("Your login has expired. Log in again.");

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", API_URL + "/storage/v1/object/" + BUCKET + "/" + path);
      xhr.setRequestHeader("Authorization", "Bearer " + data.session.access_token);
      xhr.setRequestHeader("apikey", SUPABASE_KEY.trim());
      xhr.setRequestHeader("x-upsert", "false");
      xhr.timeout = 180000;
      xhr.upload.onprogress = (event) => onProgress(Math.min(event.loaded, blob.size));
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve();
        let message = "Upload failed (error " + xhr.status + ").";
        try { message = JSON.parse(xhr.responseText).message || message; } catch (error) { /* keep default */ }
        reject(new Error(message));
      };
      xhr.onerror = () => reject(new Error("Network problem. Check your internet and try again."));
      xhr.ontimeout = () => reject(new Error("The upload took too long. Try again."));

      const form = new FormData();
      form.append("cacheControl", "31536000"); // browsers may keep the photo for a year
      form.append("", blob);
      xhr.send(form);
    });
  }

  function newId() {
    return window.crypto && crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function setState(item, percent, text) {
    item.progress.value = percent;
    item.label.textContent = text;
  }

  async function uploadOne(item, onPercent) {
    setState(item, 0, "Resizing…");
    const { full, thumb, extension } = await prepareImages(item.file);

    const name = newId() + "." + extension;
    const path = "photos/" + name;
    const thumbPath = "thumbs/" + name;
    const total = full.size + thumb.size;
    const report = (sent) => {
      const percent = Math.round((sent / total) * 95);
      setState(item, percent, "Uploading " + percent + "%");
      onPercent(percent);
    };

    try {
      await putFile(path, full, (sent) => report(sent));
      await putFile(thumbPath, thumb, (sent) => report(full.size + sent));
      setState(item, 97, "Saving…");

      const { data } = db.storage.from(BUCKET).getPublicUrl(path);
      const { error } = await db.from("photos").insert({
        title: item.title.value.trim(),
        category: item.category.value,
        image_url: data.publicUrl,
        file_path: path
      });
      if (error) throw error;
    } catch (error) {
      await db.storage.from(BUCKET).remove([path, thumbPath]); // no leftover files
      throw error;
    }
  }

  $("#uploadBtn").addEventListener("click", async () => {
    const waiting = queue.filter((item) => item.status !== "done");
    if (uploading || !waiting.length) return;

    uploading = true;
    updateButtons();
    const overall = $("#overall");
    overall.value = 0;
    overall.hidden = false;
    setMessage($("#uploadMsg"), "");

    let saved = 0;
    const failures = [];
    for (let i = 0; i < waiting.length; i++) {
      const item = waiting[i];
      item.row.classList.remove("failed");
      item.title.disabled = item.category.disabled = item.removeBtn.disabled = true;
      try {
        await uploadOne(item, (percent) => {
          overall.value = ((i + percent / 100) / waiting.length) * 100;
        });
        item.status = "done";
        item.row.classList.add("done");
        setState(item, 100, "Uploaded");
        saved++;
      } catch (error) {
        console.error(error);
        item.status = "error";
        item.row.classList.add("failed");
        item.title.disabled = item.category.disabled = item.removeBtn.disabled = false;
        setState(item, 0, "Failed: " + error.message);
        failures.push(item.file.name);
      }
      overall.value = ((i + 1) / waiting.length) * 100;
    }

    uploading = false;
    updateButtons();
    if (failures.length) {
      setMessage($("#uploadMsg"),
        saved + " uploaded, " + failures.length + " failed. Press the upload button to retry the failed ones.", "error");
    } else {
      setMessage($("#uploadMsg"),
        saved + (saved === 1 ? " photo" : " photos") + " uploaded. Now visible in the public gallery.", "success");
    }
    if (currentUserId) loadLibrary();
  });

  window.addEventListener("beforeunload", (event) => {
    if (uploading) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  /* ---------- Library and delete ---------- */

  async function loadLibrary() {
    const { data, error } = await db
      .from("photos")
      .select("id, title, category, image_url, file_path, created_at")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) {
      setMessage($("#libraryMsg"), "Could not load photos: " + error.message, "error");
      return;
    }
    library = data;
    renderLibrary();
  }

  function renderLibrary() {
    const filter = $("#libraryFilter").value;
    const items = filter ? library.filter((photo) => photo.category === filter) : library;
    const list = $("#library");
    list.textContent = "";
    $("#count").textContent = "(" + library.length + ")";

    items.forEach((photo) => {
      const li = document.createElement("li");
      const img = document.createElement("img");
      img.loading = "lazy";
      img.alt = photo.title || photo.category + " photo";
      img.addEventListener("error", () => { img.src = photo.image_url; }, { once: true });
      img.src = thumbUrlFor(photo.image_url);

      const title = document.createElement("strong");
      title.textContent = photo.title || "Untitled";
      const details = document.createElement("small");
      details.textContent = photo.category + ", " + new Date(photo.created_at).toLocaleDateString("en-IN");

      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn-danger";
      button.textContent = "Delete";
      button.setAttribute("aria-label", "Delete " + img.alt);
      button.addEventListener("click", () => deletePhoto(photo, button));

      li.append(img, title, details, button);
      list.appendChild(li);
    });

    if (!items.length) list.textContent = "No photos here yet.";
  }

  async function deletePhoto(photo, button) {
    if (!confirm("Delete this " + photo.category + " photo" + (photo.title ? " (" + photo.title + ")" : "") + "? This cannot be undone.")) return;
    button.disabled = true;
    button.textContent = "Deleting…";

    const fail = (reason) => {
      setMessage($("#libraryMsg"), "Not deleted: " + reason, "error");
      button.disabled = false;
      button.textContent = "Delete";
    };

    // 1. remove the files, 2. remove the database record
    const paths = [photo.file_path];
    if (photo.file_path.startsWith("photos/")) paths.push(photo.file_path.replace("photos/", "thumbs/"));
    const storage = await db.storage.from(BUCKET).remove(paths);
    if (storage.error) return fail(storage.error.message);

    const { data, error } = await db.from("photos").delete().eq("id", photo.id).select("id");
    if (error) return fail(error.message);
    if (!data.length) return fail("you do not have permission.");

    library = library.filter((other) => other.id !== photo.id);
    renderLibrary();
    setMessage($("#libraryMsg"), "Photo deleted.", "success");
  }

  $("#libraryFilter").addEventListener("change", renderLibrary);
  updateButtons();
})();
