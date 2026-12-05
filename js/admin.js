(function () {
  "use strict";

  const cfg = window.SITE_CONFIG;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rupees = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const STATUSES = ["new", "confirmed", "ready", "delivered", "cancelled"];
  const STATUS_LABEL = { new: "New", confirmed: "Confirmed", ready: "Ready", delivered: "Delivered", cancelled: "Cancelled" };

  const views = ["setupView", "loginView", "notAdminView", "dashView"];
  function show(id) {
    views.forEach((v) => ($("#" + v).hidden = v !== id));
    $("#signOut").hidden = id !== "dashView" && id !== "notAdminView";
  }

  let toastTimer;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 2600);
  }

  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase) {
    show("setupView");
    return;
  }

  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const nameById = new Map(window.MENU_ITEMS.map((it) => [it.id, it.name]));
  let orderFilter = "active";
  let pollTimer = null;

  // ---------- Auth ----------
  async function route() {
    const { data: { session } } = await db.auth.getSession();
    if (!session) { stopPolling(); show("loginView"); return; }
    const { data: isAdmin, error } = await db.rpc("is_admin");
    if (error || !isAdmin) { stopPolling(); show("notAdminView"); return; }
    show("dashView");
    loadOrders();
    loadStock();
    startPolling();
  }

  // "Sign in" or, the first time, "Create password" (sign up). Only emails in
  // the admins table get access, so sign-ups by anyone else see "No access".
  let signupMode = false;
  function setLoginMode(signup) {
    signupMode = signup;
    $("#loginTitle").textContent = signup ? "Create your password" : "Owner login";
    $("#loginBtn").textContent = signup ? "Create account" : "Sign in";
    $("#loginPassword").autocomplete = signup ? "new-password" : "current-password";
    $("#loginSwitch").textContent = signup ? "Already have a password? Sign in" : "First time here? Create your password";
    $("#loginError").hidden = true;
    $("#loginInfo").hidden = true;
  }
  $("#loginSwitch").addEventListener("click", () => setLoginMode(!signupMode));

  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("#loginError");
    const info = $("#loginInfo");
    const btn = $("#loginBtn");
    const email = $("#loginEmail").value.trim();
    const password = $("#loginPassword").value;
    err.hidden = true;
    info.hidden = true;
    if (signupMode && password.length < 8) {
      err.textContent = "Use at least 8 characters for your password.";
      err.hidden = false;
      return;
    }
    btn.disabled = true;
    btn.textContent = signupMode ? "Creating…" : "Signing in…";
    const { data, error } = signupMode
      ? await db.auth.signUp({ email, password })
      : await db.auth.signInWithPassword({ email, password });
    btn.disabled = false;
    btn.textContent = signupMode ? "Create account" : "Sign in";
    if (error) { err.textContent = error.message; err.hidden = false; return; }
    if (signupMode && !data.session) {
      // Email confirmation is on: the account exists but must be confirmed.
      setLoginMode(false);
      info.textContent = "Account created. Confirm it from the email Supabase sent you, then sign in here.";
      info.hidden = false;
      return;
    }
    route();
  });

  $("#signOut").addEventListener("click", async () => {
    await db.auth.signOut();
    route();
  });

  // ---------- Tabs ----------
  function selectTab(which) {
    const orders = which === "orders";
    $("#tabOrders").setAttribute("aria-selected", orders);
    $("#tabStock").setAttribute("aria-selected", !orders);
    $("#ordersPanel").hidden = !orders;
    $("#stockPanel").hidden = orders;
  }
  $("#tabOrders").addEventListener("click", () => selectTab("orders"));
  $("#tabStock").addEventListener("click", () => selectTab("stock"));

  // ---------- Orders ----------
  function startPolling() {
    stopPolling();
    pollTimer = setInterval(() => { if (!document.hidden) loadOrders(); }, 60000);
  }
  function stopPolling() { clearInterval(pollTimer); pollTimer = null; }

  function waLinkFor(phone, text) {
    let digits = String(phone).replace(/\D/g, "");
    if (digits.length === 10) digits = "91" + digits;
    return "https://wa.me/" + digits + (text ? "?text=" + encodeURIComponent(text) : "");
  }
  function prettyDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  }

  function orderHTML(o) {
    const items = (o.items || []).map((l) => {
      const choices = Array.isArray(l.choices) && l.choices.length
        ? `<span class="choices">${esc(l.choices.map((c) => nameById.get(c) || c).join(", "))}</span>` : "";
      return `<li><span>${esc(l.name)} × ${esc(l.qty)}${choices}</span><span>${rupees(l.price * l.qty)}</span></li>`;
    }).join("");
    const created = new Date(o.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    const options = STATUSES.map((s) => `<option value="${s}" ${s === o.status ? "selected" : ""}>${STATUS_LABEL[s]}</option>`).join("");
    const confirmMsg = `Hi ${o.customer_name}, this is Nina's Mishti Corner. Your order #${o.id} is confirmed for ${prettyDate(o.preferred_date)}. Total ${rupees(o.subtotal)} + delivery. Thank you!`;
    return `<article class="order is-${esc(o.status)}" data-order="${o.id}">
      <div class="order-head">
        <div><div class="order-id">#${o.id}</div><div class="order-time">${esc(created)}</div></div>
        <select data-status-for="${o.id}" aria-label="Status of order ${o.id}">${options}</select>
      </div>
      <div class="order-cust">
        <strong>${esc(o.customer_name)}</strong>
        <a href="tel:${esc(o.phone.replace(/[^\d+]/g, ""))}">${esc(o.phone)}</a>
        <a href="${esc(waLinkFor(o.phone, confirmMsg))}" target="_blank" rel="noopener">WhatsApp</a>
      </div>
      <div class="order-meta">
        <div><span class="label">When:</span> ${esc(prettyDate(o.preferred_date))}${o.preferred_time ? ", " + esc(o.preferred_time) : ""}</div>
        <div><span class="label">${o.fulfilment === "delivery" ? "Deliver to:" : "Pickup"}</span> ${o.fulfilment === "delivery" ? esc(o.address) : ""}</div>
        <div><span class="label">Payment:</span> ${esc(o.payment_method || "-")}</div>
      </div>
      <ul class="order-items">${items}</ul>
      <div class="order-total"><span>Subtotal</span><span>${rupees(o.subtotal)}</span></div>
      ${o.notes ? `<p class="order-notes">${esc(o.notes)}</p>` : ""}
    </article>`;
  }

  async function loadOrders() {
    let q = db.from("orders").select("*").order("created_at", { ascending: false }).limit(200);
    if (orderFilter === "active") q = q.in("status", ["new", "confirmed", "ready"]);
    else if (orderFilter !== "all") q = q.eq("status", orderFilter);
    const { data, error } = await q;
    const list = $("#ordersList");
    if (error) { list.innerHTML = `<p class="form-error">Couldn't load orders: ${esc(error.message)}</p>`; return; }
    list.innerHTML = data.length ? data.map(orderHTML).join("") : '<p class="muted">No orders here yet.</p>';

    const { count } = await db.from("orders").select("id", { count: "exact", head: true }).eq("status", "new");
    const pill = $("#newCount");
    pill.hidden = !count;
    pill.textContent = count || "";
  }

  $("#orderFilters").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-status]");
    if (!chip) return;
    orderFilter = chip.dataset.status;
    $$("#orderFilters .chip").forEach((c) => c.setAttribute("aria-pressed", c === chip));
    loadOrders();
  });
  $("#refreshOrders").addEventListener("click", loadOrders);

  $("#ordersList").addEventListener("change", async (e) => {
    const sel = e.target.closest("[data-status-for]");
    if (!sel) return;
    const id = Number(sel.dataset.statusFor);
    const status = sel.value;
    if (status === "cancelled" && !confirm(`Cancel order #${id}? Any reserved stock will be added back.`)) {
      loadOrders();
      return;
    }
    const { error } = await db.from("orders").update({ status }).eq("id", id);
    if (error) { toast("Couldn't update: " + error.message); loadOrders(); return; }
    toast(`Order #${id} marked ${STATUS_LABEL[status].toLowerCase()}`);
    loadOrders();
    if (status === "cancelled") loadStock();
  });

  // ---------- Stock ----------
  async function loadStock() {
    const { data, error } = await db.from("inventory").select("*");
    const list = $("#stockList");
    if (error) { list.innerHTML = `<p class="form-error">Couldn't load stock: ${esc(error.message)}</p>`; return; }
    const byId = new Map(data.map((r) => [r.product_id, r]));
    let html = "";
    for (const cat of window.MENU_CATEGORIES) {
      const rows = window.MENU_ITEMS.filter((it) => it.category === cat.id && byId.has(it.id));
      if (!rows.length) continue;
      html += `<div class="stock-group"><h2>${esc(cat.name)}</h2>`;
      for (const it of rows) {
        const r = byId.get(it.id);
        html += `<div class="stock-row${r.available ? "" : " off"}" data-product="${esc(r.product_id)}">
          <div><div class="stock-name">${esc(it.name)}</div><span class="saved" aria-live="polite"></span></div>
          <label class="toggle"><input type="checkbox" data-field="available" ${r.available ? "checked" : ""} />
            <span class="toggle-track" aria-hidden="true"></span><span>${r.available ? "Available" : "Unavailable"}</span></label>
          <div class="stock-fields">
            <label class="mini">Price (₹)<input type="number" inputmode="numeric" min="1" step="1" data-field="price" value="${r.price}" /></label>
            <label class="mini">Stock<input type="number" inputmode="numeric" min="0" step="1" data-field="stock" value="${r.stock ?? ""}" placeholder="No limit" /></label>
          </div>
        </div>`;
      }
      html += "</div>";
    }
    // Items in the database that aren't in menu-data.js (shouldn't happen, but don't hide them).
    const unknown = data.filter((r) => !nameById.has(r.product_id));
    if (unknown.length) html += `<p class="muted small">Not shown on the site (missing from menu-data.js): ${unknown.map((r) => esc(r.name)).join(", ")}</p>`;
    list.innerHTML = html;
  }

  $("#stockList").addEventListener("change", async (e) => {
    const input = e.target.closest("[data-field]");
    if (!input) return;
    const row = input.closest("[data-product]");
    const id = row.dataset.product;
    const field = input.dataset.field;
    const badge = row.querySelector(".saved");
    let value;
    if (field === "available") value = input.checked;
    else if (field === "stock") value = input.value === "" ? null : Math.max(0, Math.floor(Number(input.value)));
    else value = Math.max(1, Math.floor(Number(input.value) || 0));


    const { error } = await db.from("inventory").update({ [field]: value }).eq("product_id", id);
    badge.classList.add("show");
    badge.classList.toggle("err", Boolean(error));
    badge.textContent = error ? "Not saved" : "Saved";
    setTimeout(() => badge.classList.remove("show"), 1600);
    if (error) { toast("Couldn't save: " + error.message); return; }
    if (field === "available") {
      row.classList.toggle("off", !value);
      input.parentElement.querySelector("span:last-child").textContent = value ? "Available" : "Unavailable";
    }
    if (field === "stock" && value !== null) input.value = value;
  });

  db.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") route();
  });
  route();
})();
