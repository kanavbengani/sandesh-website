// Data layer shared by the storefront. Talks to Supabase over its REST API
// when configured; otherwise falls back to the defaults in menu-data.js.
(function () {
  const cfg = window.SITE_CONFIG;
  const hasBackend = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);

  function headers() {
    return {
      apikey: cfg.supabaseAnonKey,
      Authorization: "Bearer " + cfg.supabaseAnonKey,
      "Content-Type": "application/json",
    };
  }

  // Returns the menu items merged with live inventory (availability, stock,
  // price). Never throws: if the backend is unreachable the defaults are used.
  async function loadMenu() {
    const items = window.MENU_ITEMS.map((it) => ({ ...it, stock: null }));
    if (!hasBackend) return { items, live: false };

    try {
      const res = await fetch(
        cfg.supabaseUrl + "/rest/v1/inventory?select=product_id,available,stock,price",
        { headers: headers() }
      );
      if (!res.ok) throw new Error("HTTP " + res.status);
      const rows = await res.json();
      const byId = new Map(rows.map((r) => [r.product_id, r]));
      for (const it of items) {
        const r = byId.get(it.id);
        if (!r) continue;
        it.available = r.available;
        it.stock = r.stock;
        if (r.price) it.price = r.price;
      }
      return { items, live: true };
    } catch (err) {
      console.warn("Could not load live stock, using defaults.", err);
      return { items, live: false, error: true };
    }
  }

  // Saves the order and reserves stock. Resolves to { id } or rejects with an
  // Error whose message is safe to show to the customer.
  async function placeOrder(order) {
    if (!hasBackend) return { id: null };
    const res = await fetch(cfg.supabaseUrl + "/rest/v1/rpc/place_order", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ p_order: order }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      // Errors raised by place_order() come back with a readable message.
      const msg = body && body.message ? body.message : "Could not place the order. Please try again.";
      throw new Error(msg);
    }
    return { id: body };
  }

  window.Store = { hasBackend, loadMenu, placeOrder };
})();
