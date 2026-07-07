const BASE = "/api/method/restaurant_pos.api.";

async function call(method, args = {}) {
  const res = await fetch(BASE + method, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-Frappe-CSRF-Token": window.csrf_token || "",
    },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = parseServerMessage(data) || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data.message;
}

function parseServerMessage(data) {
  try {
    const raw = data._server_messages && JSON.parse(data._server_messages)[0];
    return raw ? JSON.parse(raw).message.replace(/<[^>]+>/g, "") : data.exception;
  } catch {
    return null;
  }
}

export const api = {
  getContext: () => call("get_pos_context"),
  openOrder: (table) => call("open_order", { table }),
  getOrder: (order) => call("get_order", { order }),
  updateItems: (order, items) => call("update_order_items", { order, items }),
  fireKot: (order) => call("fire_kot", { order }),
  openTickets: (station) => call("get_open_tickets", { station }),
  updateKotItem: (ticket, row_name, status) =>
    call("update_kot_item", { ticket, row_name, status }),
  settle: (order, payments) => call("settle_order", { order, payments }),
  cancelOrder: (order) => call("cancel_order", { order }),
  currentShift: () => call("get_current_shift"),
  openShift: (opening_cash) => call("open_shift", { opening_cash }),
  closeShift: (counted_cash, notes) => call("close_shift", { counted_cash, notes }),
};
