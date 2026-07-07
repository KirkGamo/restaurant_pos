import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import flt, now_datetime


class RestaurantOrder(Document):
	# ------------------------------------------------------------------ lifecycle
	def validate(self):
		if not self.waiter:
			self.waiter = frappe.session.user
		if not self.customer:
			self.customer = frappe.get_cached_doc("Restaurant POS Settings").default_customer

		total = 0.0
		for row in self.items:
			row.amount = flt(row.qty) * flt(row.rate)
			total += row.amount
		self.net_total = total
		# Taxes are applied at invoice time (see settle); order totals stay net.
		self.grand_total = total

		if self.status == "Draft" and any(r.kot_status != "Pending" for r in self.items):
			self.status = "In Progress"

	def after_insert(self):
		self._set_table(status="Occupied", current_order=self.name)

	def on_update(self):
		frappe.publish_realtime("restaurant_pos:update", {"kind": "order"}, after_commit=True)

	# ------------------------------------------------------------------ actions
	@frappe.whitelist()
	def fire_kot(self) -> list[str]:
		"""Create one KOT Ticket per kitchen station for all Pending lines."""
		pending = [r for r in self.items if r.kot_status == "Pending"]
		if not pending:
			frappe.throw(_("No pending items to fire."))

		by_station: dict[str, list] = {}
		for row in pending:
			station = row.kitchen_station or "Main Kitchen"
			by_station.setdefault(station, []).append(row)

		tickets = []
		for station, rows in by_station.items():
			ticket = frappe.new_doc("KOT Ticket")
			ticket.restaurant_order = self.name
			ticket.kitchen_station = station
			ticket.fired_at = now_datetime()
			for row in rows:
				ticket.append(
					"items",
					{"item_name": row.item_name, "qty": row.qty, "notes": row.notes, "order_item": row.name},
				)
			ticket.insert()
			tickets.append(ticket.name)

		for row in pending:
			row.kot_status = "Fired"
		self.status = "In Progress"
		self.save()
		return tickets

	@frappe.whitelist()
	def settle(self, payments: list[dict]) -> str | None:
		from restaurant_pos.restaurant_pos.doctype.pos_shift.pos_shift import get_open_shift

		if self.status in ("Paid", "Cancelled"):
			frappe.throw(_("Order is already closed."))
		if not self.items:
			frappe.throw(_("Cannot settle an empty order."))

		shift = get_open_shift()
		if not shift:
			frappe.throw(_("Open a shift before settling orders."))

		paid = sum(flt(p.get("amount")) for p in payments or [])
		if paid < flt(self.grand_total):
			frappe.throw(
				_("Paid amount {0} is less than the order total {1}.").format(paid, self.grand_total)
			)

		settings = frappe.get_cached_doc("Restaurant POS Settings")
		invoice_name = None

		if settings.invoice_mode == "Sales Invoice":
			invoice_name = self._make_invoice("Sales Invoice", settings, payments)
		elif settings.invoice_mode == "POS Invoice":
			invoice_name = self._make_invoice("POS Invoice", settings, payments)

		self.shift = shift
		self.payments = []
		for p in payments or []:
			self.append(
				"payments", {"mode_of_payment": p["mode_of_payment"], "amount": flt(p["amount"])}
			)

		self.status = "Paid"
		self.save()
		self._set_table(status="Available", current_order=None)

		open_tickets = frappe.get_all(
			"KOT Ticket",
			filters={"restaurant_order": self.name, "status": ["in", ["Open", "In Progress"]]},
			pluck="name",
		)
		for name in open_tickets:
			frappe.db.set_value("KOT Ticket", name, "status", "Completed")

		return invoice_name

	@frappe.whitelist()
	def cancel_order(self):
		if self.status == "Paid":
			frappe.throw(_("Paid orders cannot be cancelled from the POS."))
		self.status = "Cancelled"
		self.save()
		self._set_table(status="Available", current_order=None)
		for name in frappe.get_all(
			"KOT Ticket",
			filters={"restaurant_order": self.name, "status": ["in", ["Open", "In Progress"]]},
			pluck="name",
		):
			frappe.db.set_value("KOT Ticket", name, "status", "Cancelled")

	# ------------------------------------------------------------------ helpers
	def _make_invoice(self, doctype: str, settings, payments: list[dict]) -> str:
		if not self.customer:
			frappe.throw(_("Set a Default Customer in Restaurant POS Settings first."))
		if doctype == "POS Invoice" and not settings.pos_profile:
			frappe.throw(_("Set a POS Profile in Restaurant POS Settings for POS Invoice mode."))

		inv = frappe.new_doc(doctype)
		inv.customer = self.customer
		inv.is_pos = 1
		if doctype == "POS Invoice":
			inv.pos_profile = settings.pos_profile
		if doctype == "Sales Invoice":
			inv.update_stock = settings.update_stock

		for row in self.items:
			inv.append("items", {"item_code": row.item, "qty": row.qty, "rate": row.rate})

		if settings.taxes_and_charges:
			inv.taxes_and_charges = settings.taxes_and_charges
			inv.set_missing_values()

		for p in payments:
			inv.append(
				"payments",
				{"mode_of_payment": p["mode_of_payment"], "amount": flt(p["amount"])},
			)

		inv.set_missing_values()
		inv.insert()
		inv.submit()

		self.invoice_type = doctype
		self.invoice = inv.name
		return inv.name

	def _set_table(self, status: str, current_order: str | None):
		if self.table:
			frappe.db.set_value(
				"Restaurant Table", self.table, {"status": status, "current_order": current_order}
			)
		frappe.publish_realtime("restaurant_pos:update", {"kind": "table"}, after_commit=True)
