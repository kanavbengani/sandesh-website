(function () {
  "use strict";

  const cfg = window.SITE_CONFIG;
  const CART_KEY = "nmc-cart-v1";
  const COUNTED_UNITS = new Set(["piece", "shot"]); // count toward the minimum order

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const state = {
    items: [],
    byId: new Map(),
    cart: loadCart(), // [{ key, id, qty, choices? }]
    filter: "all",
    inStockOnly: false,
    platterFor: null,
    lastFocus: null,
  };

  // ---------- Helpers ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  const rupees = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const waLink = (text) => "https://wa.me/" + cfg.whatsappNumber + (text ? "?text=" + encodeURIComponent(text) : "");

  function loadCart() {
    try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; }
  }
  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch { /* private mode */ }
  }

  function isAvailable(item) {
    return item.available && (item.stock == null || item.stock > 0);
  }
  function maxQty(item) {
    return item.stock == null ? 99 : item.stock;
  }
  function qtyInCart(id) {
    return state.cart.filter((l) => l.id === id).reduce((n, l) => n + l.qty, 0);
  }
  function unitLabel(item) {
    return item.unit === "piece" ? "per piece" : item.unit === "shot" ? "per shot" : item.unit;
  }

  let toastTimer;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 2600);
  }

  function localISODate(d) {
    const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return z.toISOString().slice(0, 10);
  }
  function minOrderDate() {
    const d = new Date();
    d.setDate(d.getDate() + (cfg.leadDays || 0));
    return localISODate(d);
  }
  function prettyDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  }

  // ---------- Static text from config ----------
  function fillConfigText() {
    $$("[data-gpay]").forEach((el) => (el.textContent = cfg.gpayNumber));
    $$("[data-min-pieces]").forEach((el) => (el.textContent = cfg.minPieces));
    $("#heroWhatsApp").href = waLink("Hi Nina! I have a question about your sandesh.");
    $("#footerWhatsApp").href = waLink();
    $("#footerWhatsAppText").textContent = cfg.whatsappDisplay;
    $("#footerInstagram").href = cfg.instagramUrl;
    $("#footerInstagramText").textContent = "@" + cfg.instagramHandle;
    $("#footerOwner").textContent = "Homemade sandesh by " + cfg.ownerName;
    $("#infoChips").innerHTML = [
      `Min. order <strong>${cfg.minPieces} pcs</strong>`,
      `Delivery <strong>charges extra</strong>`,
      `Pay by <strong>cash or GPay</strong>`,
    ].map((t) => `<li>${t}</li>`).join("");
    const date = $("#orderDate");
    date.min = minOrderDate();
    date.value = minOrderDate();
    $("#placeOrderHint").textContent = window.Store.hasBackend
      ? "We'll confirm your order and delivery charge on WhatsApp."
      : "This opens WhatsApp with your order ready to send.";
  }

  // ---------- Menu rendering ----------
  const SANDESH_SVG =
    '<svg viewBox="0 0 100 80" aria-hidden="true"><ellipse cx="50" cy="68" rx="38" ry="7" fill="rgba(0,0,0,.18)"/>' +
    '<path d="M14 60c0-21 16-37 36-37s36 16 36 37c0 4-16 7-36 7s-36-3-36-7Z" fill="#fff8ec"/>' +
    '<path d="M27 57c2-13 11-23 23-25M73 57c-2-13-11-23-23-25M39 61c0-12 4-22 11-28M61 61c0-12-4-22-11-28" stroke="rgba(150,100,50,.28)" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
    '<circle cx="50" cy="28" r="5.5" fill="#6aa84f"/><circle cx="44" cy="31" r="2.6" fill="#e8b923"/></svg>';

  function stockBadge(item) {
    if (!item.available) return `<span class="stock stock-out">${item.category === "seasonal" ? "Out of season" : "Not available"}</span>`;
    if (item.stock === 0) return '<span class="stock stock-out">Sold out</span>';
    if (item.stock != null && item.stock <= cfg.lowStockThreshold) return `<span class="stock stock-low">Only ${item.stock} left</span>`;
    return '<span class="stock stock-in">Available</span>';
  }

  function controlsHTML(item) {
    if (!isAvailable(item)) return `<button class="add-btn" type="button" disabled>Unavailable</button>`;
    if (item.choose) {
      const n = qtyInCart(item.id);
      return `<button class="add-btn" type="button" data-action="platter" data-id="${item.id}">${n ? `Add another (${n})` : "Choose & add"}</button>`;
    }
    const q = qtyInCart(item.id);
    if (!q) return `<button class="add-btn" type="button" data-action="add" data-id="${item.id}">Add</button>`;
    return `<div class="stepper" role="group" aria-label="Quantity of ${esc(item.name)}">
      <button type="button" data-action="dec" data-id="${item.id}" aria-label="Remove one">−</button>
      <output aria-live="polite">${q}</output>
      <button type="button" data-action="inc" data-id="${item.id}" aria-label="Add one" ${q >= maxQty(item) ? "disabled" : ""}>+</button>
    </div>`;
  }

  function cardHTML(item) {
    const media = item.image
      ? `<img src="${item.image}" alt="${esc(item.name)}" loading="lazy" width="400" height="300" />`
      : `<div class="tile" style="--tint:${item.tint || "#d9a066"}">${SANDESH_SVG}</div>`;
    return `<article class="card${isAvailable(item) ? "" : " is-out"}" data-card="${item.id}">
      <div class="card-media">${media}${item.chefSpecial ? '<span class="badge-special">Chef\'s special</span>' : ""}</div>
      <div class="card-body">
        <h4 class="card-title">${esc(item.name)}</h4>
        <p class="card-desc">${esc(item.desc)}</p>
        ${stockBadge(item)}
        <div class="card-foot">
          <span class="price">${rupees(item.price)} <small>${esc(unitLabel(item))}</small></span>
          <span class="controls" data-controls="${item.id}">${controlsHTML(item)}</span>
        </div>
      </div>
    </article>`;
  }

  function renderChips() {
    const chips = [{ id: "all", name: "All" }, { id: "chef", name: "Chef's specials" }, ...window.MENU_CATEGORIES];
    $("#categoryChips").innerHTML = chips
      .map((c) => `<button class="chip" type="button" data-filter="${c.id}" aria-pressed="${state.filter === c.id}">${esc(c.name)}</button>`)
      .join("");
  }

  function renderMenu() {
    const visible = (it) => (!state.inStockOnly || isAvailable(it)) && (state.filter !== "chef" || it.chefSpecial);
    let html = "";
    for (const cat of window.MENU_CATEGORIES) {
      if (state.filter !== "all" && state.filter !== "chef" && state.filter !== cat.id) continue;
      const items = state.items.filter((it) => it.category === cat.id && visible(it));
      if (!items.length) continue;
      html += `<section class="menu-section" id="cat-${cat.id}">
        <div class="section-head"><h3>${esc(cat.name)}</h3>${cat.blurb ? `<p>${esc(cat.blurb)}</p>` : ""}</div>
        <div class="grid">${items.map(cardHTML).join("")}</div>
      </section>`;
    }
    $("#menuSections").innerHTML = html || '<p class="empty-filter">Nothing here right now. Try another category.</p>';
  }

  function refreshControls(id) {
    const el = document.querySelector(`[data-controls="${id}"]`);
    if (el) el.innerHTML = controlsHTML(state.byId.get(id));
  }

  // ---------- Cart ----------
  function addToCart(id, qty = 1, choices) {
    const item = state.byId.get(id);
    if (!item || !isAvailable(item)) return;
    const key = choices ? id + ":" + choices.join("|") : id;
    if (qtyInCart(id) + qty > maxQty(item)) {
      toast(`Sorry, only ${item.stock} ${item.name} left.`);
      return;
    }
    const line = state.cart.find((l) => l.key === key);
    if (line) line.qty += qty;
    else state.cart.push({ key, id, qty, ...(choices ? { choices } : {}) });
    cartChanged(id);
    const btn = $("#cartBtn");
    btn.classList.remove("bump"); void btn.offsetWidth; btn.classList.add("bump");
  }

  function setLineQty(key, qty) {
    const line = state.cart.find((l) => l.key === key);
    if (!line) return;
    const item = state.byId.get(line.id);
    const others = qtyInCart(line.id) - line.qty;
    qty = Math.max(0, Math.min(qty, maxQty(item) - others));
    if (qty === 0) state.cart = state.cart.filter((l) => l !== line);
    else line.qty = qty;
    cartChanged(line.id);
  }

  function cartChanged(id) {
    saveCart();
    if (id) refreshControls(id);
    renderCart();
  }

  function cartTotals() {
    let subtotal = 0, count = 0, pieces = 0;
    for (const l of state.cart) {
      const it = state.byId.get(l.id);
      if (!it) continue;
      subtotal += it.price * l.qty;
      count += l.qty;
      if (COUNTED_UNITS.has(it.unit)) pieces += l.qty;
    }
    return { subtotal, count, pieces };
  }

  function minShortfall() {
    const { pieces } = cartTotals();
    return pieces > 0 && pieces < cfg.minPieces ? cfg.minPieces - pieces : 0;
  }

  function renderCart() {
    const { subtotal, count } = cartTotals();
    const cc = $("#cartCount");
    cc.hidden = count === 0;
    cc.textContent = count;

    const bar = $("#cartBar");
    const sheetOpen = !$("#cartSheet").hidden;
    bar.hidden = count === 0 || sheetOpen;
    $("#cartBarCount").textContent = count + (count === 1 ? " item" : " items");
    $("#cartBarTotal").textContent = rupees(subtotal);

    const empty = state.cart.length === 0;
    $("#cartEmpty").hidden = !empty;
    $("#cartSummary").hidden = empty;
    $("#checkoutForm").hidden = empty;

    $("#cartLines").innerHTML = state.cart.map((l) => {
      const it = state.byId.get(l.id);
      if (!it) return "";
      const meta = l.choices
        ? esc(l.choices.map((c) => state.byId.get(c)?.name.replace(/ Sandesh$/, "") || c).join(", "))
        : `${rupees(it.price)} ${esc(unitLabel(it))}`;
      return `<li class="cart-line">
        <span class="cart-line-name">${esc(it.name)}</span>
        <span class="cart-line-price">${rupees(it.price * l.qty)}</span>
        <span class="cart-line-meta">${meta}</span>
        <div class="stepper light" role="group" aria-label="Quantity of ${esc(it.name)}">
          <button type="button" data-line-dec="${esc(l.key)}" aria-label="Remove one">−</button>
          <output>${l.qty}</output>
          <button type="button" data-line-inc="${esc(l.key)}" aria-label="Add one" ${qtyInCart(l.id) >= maxQty(it) ? "disabled" : ""}>+</button>
        </div>
      </li>`;
    }).join("");

    $("#cartSubtotal").textContent = rupees(subtotal);
    const short = minShortfall();
    const warn = $("#minWarning");
    warn.hidden = !short;
    if (short) warn.textContent = `Minimum order is ${cfg.minPieces} pieces. Add ${short} more piece${short > 1 ? "s" : ""} to place your order.`;
    $("#placeOrderBtn").disabled = Boolean(short) || empty;
  }

  // Drop items that are no longer available and cap quantities to stock.
  function reconcileCart() {
    let changed = false;
    const next = [];
    for (const l of state.cart) {
      const it = state.byId.get(l.id);
      if (!it || !isAvailable(it)) { changed = true; continue; }
      const room = maxQty(it) - next.filter((n) => n.id === l.id).reduce((s, n) => s + n.qty, 0);
      if (room <= 0) { changed = true; continue; }
      if (l.qty > room) { l.qty = room; changed = true; }
      next.push(l);
    }
    state.cart = next;
    if (changed) { saveCart(); toast("Your cart was updated to match what's available."); }
  }

  // ---------- Sheet & modal ----------
  function openSheet() {
    state.lastFocus = document.activeElement;
    $("#cartView").hidden = false;
    $("#doneView").hidden = true;
    $("#sheetBackdrop").hidden = false;
    $("#cartSheet").hidden = false;
    document.body.classList.add("sheet-open");
    renderCart();
    $("#cartSheet .icon-btn").focus();
  }
  function closeSheet() {
    $("#sheetBackdrop").hidden = true;
    $("#cartSheet").hidden = true;
    document.body.classList.remove("sheet-open");
    renderCart();
    if (state.lastFocus) state.lastFocus.focus();
  }

  function openPlatter(id) {
    const platter = state.byId.get(id);
    state.platterFor = id;
    state.lastFocus = document.activeElement;
    const n = platter.choose;
    $("#platterTitle").textContent = `Choose ${n} varieties`;
    const options = state.items.filter((it) => it.category === "sandesh" || (it.category === "seasonal" && it.unit === "piece"));
    $("#platterOptions").innerHTML = options.map((it) => {
      const ok = isAvailable(it);
      return `<li><label><input type="checkbox" value="${it.id}" ${ok ? "" : "disabled"} />
        <span>${esc(it.name)}${ok ? "" : ' <span class="muted small">(unavailable)</span>'}</span></label></li>`;
    }).join("");
    updatePlatterCount();
    $("#platterModal").hidden = false;
    document.body.classList.add("sheet-open");
    $("#platterModal .icon-btn").focus();
  }
  function updatePlatterCount() {
    const n = state.byId.get(state.platterFor).choose;
    const boxes = $$("#platterOptions input");
    const picked = boxes.filter((b) => b.checked).length;
    boxes.forEach((b) => {
      const unavailable = !isAvailable(state.byId.get(b.value));
      b.disabled = unavailable || (!b.checked && picked >= n);
    });
    $("#platterCount").textContent = `${picked} of ${n} selected`;
    $("#platterAdd").disabled = picked !== n;
  }
  function closePlatter() {
    $("#platterModal").hidden = true;
    if ($("#cartSheet").hidden) document.body.classList.remove("sheet-open");
    if (state.lastFocus) state.lastFocus.focus();
  }

  // ---------- Checkout ----------
  function validate(form) {
    const errors = [];
    const mark = (el, bad) => el.setAttribute("aria-invalid", bad ? "true" : "false");
    const name = form.name.value.trim();
    const phoneDigits = form.phone.value.replace(/\D/g, "");
    const delivery = form.fulfilment.value === "delivery";
    const address = form.address.value.trim();
    const date = form.date.value;

    mark(form.name, !name); if (!name) errors.push("your name");
    const phoneOk = phoneDigits.length >= 10 && phoneDigits.length <= 13;
    mark(form.phone, !phoneOk); if (!phoneOk) errors.push("a valid phone number");
    const addrOk = !delivery || address.length >= 8;
    mark(form.address, !addrOk); if (!addrOk) errors.push("your delivery address");
    const dateOk = date && date >= form.date.min;
    mark(form.date, !dateOk);
    if (!dateOk) errors.push(cfg.leadDays ? `a date from ${prettyDate(form.date.min)} onwards` : "a date");

    return errors;
  }

  function buildOrder(form) {
    return {
      customer_name: form.name.value.trim(),
      phone: form.phone.value.trim(),
      fulfilment: form.fulfilment.value,
      address: form.fulfilment.value === "delivery" ? form.address.value.trim() : null,
      preferred_date: form.date.value,
      preferred_time: form.time.value,
      payment_method: form.payment.value,
      notes: form.notes.value.trim() || null,
      items: state.cart.map((l) => ({ product_id: l.id, qty: l.qty, ...(l.choices ? { choices: l.choices } : {}) })),
    };
  }

  function whatsappMessage(order, orderId) {
    const lines = [];
    lines.push(`Hi Nina! I'd like to place an order${orderId ? ` (Order #${orderId})` : ""}.`, "");
    for (const l of state.cart) {
      const it = state.byId.get(l.id);
      lines.push(`• ${it.name} × ${l.qty} = ${rupees(it.price * l.qty)}`);
      if (l.choices) lines.push(`   (${l.choices.map((c) => state.byId.get(c)?.name || c).join(", ")})`);
    }
    lines.push("", `Subtotal: ${rupees(cartTotals().subtotal)} (+ delivery)`, "");
    lines.push(`Name: ${order.customer_name}`, `Phone: ${order.phone}`);
    lines.push(order.fulfilment === "delivery" ? `Delivery to: ${order.address}` : "Pickup");
    lines.push(`Date: ${prettyDate(order.preferred_date)}, ${order.preferred_time}`);
    lines.push(`Payment: ${order.payment_method}`);
    if (order.notes) lines.push(`Notes: ${order.notes}`);
    return lines.join("\n");
  }

  async function onSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const errBox = $("#formError");
    errBox.hidden = true;
    if (minShortfall()) return;

    const errors = validate(form);
    if (errors.length) {
      errBox.textContent = "Please add " + errors.join(", ") + ".";
      errBox.hidden = false;
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }

    const order = buildOrder(form);
    const btn = $("#placeOrderBtn");

    if (!window.Store.hasBackend) {
      // No backend: WhatsApp is the order channel. Open it straight from the
      // click so pop-up blockers allow it.
      const url = waLink(whatsappMessage(order));
      window.open(url, "_blank", "noopener");
      showDone(null, url);
      return;
    }

    btn.disabled = true;
    btn.textContent = "Placing order…";
    try {
      const { id } = await window.Store.placeOrder(order);
      const url = waLink(whatsappMessage(order, id));
      showDone(id, url);
      refreshMenu();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.hidden = false;
      refreshMenu(); // stock may have changed
    } finally {
      btn.textContent = "Place order";
      btn.disabled = Boolean(minShortfall());
    }
  }

  function showDone(orderId, url) {
    $("#doneTitle").textContent = orderId ? `Order #${orderId} received!` : "Almost done!";
    $("#doneText").textContent = orderId
      ? "Thank you! Tap below to send your order on WhatsApp so Nina can confirm it and the delivery charge."
      : "WhatsApp should have opened with your order. Just hit send. If it didn't open, tap the button below.";
    $("#doneWhatsApp").href = url;
    $("#cartView").hidden = true;
    $("#doneView").hidden = false;
    // Keep the customer's details for next time, but empty the cart.
    const ids = state.cart.map((l) => l.id);
    state.cart = [];
    saveCart();
    ids.forEach(refreshControls);
    renderCart();
    $("#orderNotes").value = "";
  }

  // ---------- Events ----------
  function bindEvents() {
    $("#categoryChips").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-filter]");
      if (!chip) return;
      state.filter = chip.dataset.filter;
      renderChips();
      renderMenu();
      $("#menu").scrollIntoView({ behavior: "smooth" });
    });

    $("#inStockOnly").addEventListener("change", (e) => {
      state.inStockOnly = e.target.checked;
      renderMenu();
    });

    $("#menuSections").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      if (action === "add") {
        const item = state.byId.get(id);
        // Start per-piece items at a sensible amount so the minimum is easy to reach.
        const start = COUNTED_UNITS.has(item.unit) && cartTotals().pieces === 0 ? Math.min(cfg.minPieces, maxQty(item)) : 1;
        addToCart(id, start);
        if (start > 1) toast(`Added ${start} × ${item.name}`);
      } else if (action === "inc") addToCart(id, 1);
      else if (action === "dec") {
        const line = state.cart.find((l) => l.key === id);
        if (line) setLineQty(id, line.qty - 1);
      } else if (action === "platter") openPlatter(id);
    });

    $("#cartBtn").addEventListener("click", openSheet);
    $("#cartBar").addEventListener("click", openSheet);
    $("#sheetBackdrop").addEventListener("click", closeSheet);
    $$("[data-close-sheet]").forEach((b) => b.addEventListener("click", closeSheet));
    $("#doneClose").addEventListener("click", closeSheet);

    $("#cartLines").addEventListener("click", (e) => {
      const inc = e.target.closest("[data-line-inc]");
      const dec = e.target.closest("[data-line-dec]");
      if (inc) {
        const l = state.cart.find((x) => x.key === inc.dataset.lineInc);
        if (l) setLineQty(l.key, l.qty + 1);
      } else if (dec) {
        const l = state.cart.find((x) => x.key === dec.dataset.lineDec);
        if (l) setLineQty(l.key, l.qty - 1);
      }
    });

    $("#platterOptions").addEventListener("change", updatePlatterCount);
    $("#platterAdd").addEventListener("click", () => {
      const choices = $$("#platterOptions input:checked").map((b) => b.value).sort();
      addToCart(state.platterFor, 1, choices);
      closePlatter();
      toast("Platter added to your cart");
    });
    $$("[data-close-modal]").forEach((b) => b.addEventListener("click", closePlatter));
    $("#platterModal").addEventListener("click", (e) => { if (e.target.id === "platterModal") closePlatter(); });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!$("#platterModal").hidden) closePlatter();
      else if (!$("#cartSheet").hidden) closeSheet();
    });

    const form = $("#checkoutForm");
    form.addEventListener("submit", onSubmit);
    form.addEventListener("change", (e) => {
      if (e.target.name === "fulfilment") $("#addressField").hidden = e.target.value !== "delivery";
      if (e.target.name === "payment") $("#gpayHint").hidden = e.target.value !== "GPay";
    });
    form.addEventListener("input", (e) => {
      if (e.target.getAttribute("aria-invalid") === "true") e.target.setAttribute("aria-invalid", "false");
    });

    // Remember the customer's details on this device for next time.
    const remembered = ["name", "phone", "address"];
    try {
      const saved = JSON.parse(localStorage.getItem("nmc-customer") || "{}");
      remembered.forEach((k) => { if (saved[k]) form[k].value = saved[k]; });
    } catch { /* ignore */ }
    form.addEventListener("change", () => {
      try {
        const data = Object.fromEntries(remembered.map((k) => [k, form[k].value.trim()]));
        localStorage.setItem("nmc-customer", JSON.stringify(data));
      } catch { /* ignore */ }
    });
  }

  // ---------- Boot ----------
  async function refreshMenu() {
    const { items, live, error } = await window.Store.loadMenu();
    state.items = items;
    state.byId = new Map(items.map((it) => [it.id, it]));
    reconcileCart();
    renderMenu();
    renderCart();
    const note = $("#stockNote");
    note.hidden = !(window.Store.hasBackend && error);
    if (error) note.textContent = "We couldn't load live stock just now. Availability will be confirmed on WhatsApp.";
    return live;
  }

  fillConfigText();
  renderChips();
  bindEvents();
  refreshMenu();
})();
