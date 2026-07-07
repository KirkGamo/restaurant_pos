"""Whitelisted API surface for the Restaurant POS SPA.

All endpoints require an authenticated session (allow_guest is never set).
Front end calls these via /api/method/restaurant_pos.api.<fn>.
"""

import json

import frappe
from frappe import _
from frappe.utils import flt


def _parse(value):
	return json.loads(value) if isinstance(value, str) else value


@frappe.whitelist()
def get_pos_context():
	"""Everything the SPA needs on boot: floors, tables, menu, settings."""
	settings = frappe.get_cached_doc("Restaurant POS Settings")

	floors = frappe.get_all("Restaurant Floor", fields=["name", "floor_name"], order_by="floor_name")

	tables = frappe.get_all(
		"Restaurant Table",
		fields=["name", "table_number", "floor", "seats", "status", "current_order"],
		order_by="table_number",
	)

	menu_items = []
	menu_name = frappe.db.get_value("Restaurant Menu", {"enabled": 1}, "name")
	if menu_name:
		menu = frappe.get_cached_doc("Restaurant Menu", menu_name)
		menu_items = [
			{
				"item_code": row.item,
				"item_name": row.item_name,
				"rate": row.rate,
				"course": row.course,
				"kitchen_station": row.kitchen_station,
			}
			for row in menu.items
			if row.available
		]

	return {
		"floors": floors,
		"tables": tables,
		"menu": menu_items,
		"settings": {
			"currency": frappe.defaults.get_global_default("currency"),
			"invoice_mode": settings.invoice_mode,
		},
		"user": frappe.session.user,
	}


@frappe.whitelist()
def open_order(table: str):
	"""Return the table's open order, creating one if needed."""
	table_doc = frappe.get_doc("Restaurant Table", table)

	if table_doc.current_order and frappe.db.exists("Restaurant Order", table_doc.current_order):
		order = frappe.get_doc("Restaurant Order", table_doc.current_order)
		if order.status in ("Draft", "In Progress"):
			return order.as_dict()

	order = frappe.new_doc("Restaurant Order")
	order.table = table
	order.insert()
	frappe.db.commit()
	return order.as_dict()


@frappe.whitelist()
def get_order(order: str):
	return frappe.get_doc("Restaurant Order", order).as_dict()


@frappe.whitelist()
def update_order_items(order: str, items):
	"""Replace the not-yet-fired lines of an order.

	`items`: [{item_code, item_name, qty, rate, notes, kitchen_station}]
	Fired lines are locked; only Pending rows are rewritten.
	"""
	items = _parse(items)
	doc = frappe.get_doc("Restaurant Order", order)

	if doc.status in ("Paid", "Cancelled"):
		frappe.throw(_("Order {0} is closed.").format(order))

	kept = [row for row in doc.items if row.kot_status != "Pending"]
	doc.items = []
	for row in kept:
		doc.append("items", row)
	for line in items:
		doc.append(
			"items",
			{
				"item": line["item_code"],
				"item_name": line.get("item_name"),
				"qty": flt(line.get("qty"), 3),
				"rate": flt(line.get("rate")),
				"notes": line.get("notes"),
				"kitchen_station": line.get("kitchen_station"),
				"kot_status": "Pending",
			},
		)
	doc.save()
	frappe.db.commit()
	return doc.as_dict()


@frappe.whitelist()
def fire_kot(order: str):
	doc = frappe.get_doc("Restaurant Order", order)
	tickets = doc.fire_kot()
	frappe.db.commit()
	return {"order": doc.as_dict(), "tickets": tickets}


@frappe.whitelist()
def get_open_tickets(station: str | None = None):
	filters = {"status": ["in", ["Open", "In Progress"]]}
	if station:
		filters["kitchen_station"] = station

	names = frappe.get_all("KOT Ticket", filters=filters, order_by="creation asc", pluck="name")
	return [frappe.get_doc("KOT Ticket", n).as_dict() for n in names]


@frappe.whitelist()
def update_kot_item(ticket: str, row_name: str, status: str):
	if status not in ("Preparing", "Ready"):
		frappe.throw(_("Invalid KOT item status."))

	doc = frappe.get_doc("KOT Ticket", ticket)
	row = next((r for r in doc.items if r.name == row_name), None)
	if not row:
		frappe.throw(_("Ticket line not found."))

	row.status = status
	if all(r.status == "Ready" for r in doc.items):
		doc.status = "Completed"
	elif doc.status == "Open":
		doc.status = "In Progress"
	doc.save()

	# reflect readiness back onto the order line
	frappe.db.set_value(
		"Restaurant Order Item", row.order_item, "kot_status", "Ready" if status == "Ready" else "Fired"
	)
	frappe.publish_realtime("restaurant_pos:update", {"kind": "kot"}, after_commit=True)
	frappe.db.commit()
	return doc.as_dict()


@frappe.whitelist()
def settle_order(order: str, payments):
	"""payments: [{mode_of_payment, amount}]"""
	doc = frappe.get_doc("Restaurant Order", order)
	invoice = doc.settle(_parse(payments))
	frappe.db.commit()
	return {"order": doc.as_dict(), "invoice": invoice}


@frappe.whitelist()
def cancel_order(order: str):
	doc = frappe.get_doc("Restaurant Order", order)
	doc.cancel_order()
	frappe.db.commit()
	return doc.as_dict()


@frappe.whitelist()
def get_pos_context():
	"""Everything the SPA needs on boot: floors, tables, menu, settings."""
	if frappe.session.user == "Guest":
		frappe.throw(_("Please log in to use the POS."), frappe.AuthenticationError)

	settings = frappe.get_cached_doc("Restaurant POS Settings")

	floors = frappe.get_all("Restaurant Floor", fields=["name", "floor_name"], order_by="floor_name")

	tables = frappe.get_all(
		"Restaurant Table",
		fields=["name", "table_number", "floor", "seats", "status", "current_order"],
		order_by="table_number",
	)

	menu_items = []
	menu_name = frappe.db.get_value("Restaurant Menu", {"enabled": 1}, "name")
	if menu_name:
		menu = frappe.get_cached_doc("Restaurant Menu", menu_name)
		menu_items = [
			{
				"item_code": row.item,
				"item_name": row.item_name,
				"rate": row.rate,
				"course": row.course,
				"kitchen_station": row.kitchen_station,
			}
			for row in menu.items
			if row.available
		]

	return {
		"floors": floors,
		"tables": tables,
		"menu": menu_items,
		"settings": {
			"currency": frappe.defaults.get_global_default("currency"),
			"invoice_mode": settings.invoice_mode,
		},
		"user": frappe.session.user,
	}


@frappe.whitelist()
def get_current_shift():
	from restaurant_pos.restaurant_pos.doctype.pos_shift.pos_shift import get_open_shift

	name = get_open_shift()
	return frappe.get_doc("POS Shift", name).as_dict() if name else None


@frappe.whitelist()
def open_shift(opening_cash):
	shift = frappe.new_doc("POS Shift")
	shift.opening_cash = flt(opening_cash)
	shift.insert()
	frappe.db.commit()
	return shift.as_dict()


@frappe.whitelist()
def close_shift(counted_cash, notes: str | None = None):
	from restaurant_pos.restaurant_pos.doctype.pos_shift.pos_shift import get_open_shift

	name = get_open_shift()
	if not name:
		frappe.throw(_("No open shift to close."))
	result = frappe.get_doc("POS Shift", name).close(flt(counted_cash), notes)
	frappe.db.commit()
	return result