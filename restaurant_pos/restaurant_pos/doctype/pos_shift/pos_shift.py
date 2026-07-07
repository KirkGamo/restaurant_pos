import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import flt, now_datetime


class POSShift(Document):
	def validate(self):
		if not self.cashier:
			self.cashier = frappe.session.user
		if not self.opening_time:
			self.opening_time = now_datetime()

		if self.status == "Open":
			other = frappe.db.exists(
				"POS Shift",
				{"cashier": self.cashier, "status": "Open", "name": ["!=", self.name or ""]},
			)
			if other:
				frappe.throw(_("{0} already has an open shift ({1}).").format(self.cashier, other))

	def close(self, counted_cash: float, notes: str | None = None) -> dict:
		if self.status == "Closed":
			frappe.throw(_("Shift {0} is already closed.").format(self.name))

		totals = self.settlement_totals()
		cash_modes = set(frappe.get_all("Mode of Payment", filters={"type": "Cash"}, pluck="name"))
		cash_collected = sum(amount for mode, amount in totals.items() if mode in cash_modes)

		self.expected_cash = flt(self.opening_cash) + cash_collected
		self.counted_cash = flt(counted_cash)
		self.difference = self.counted_cash - self.expected_cash
		self.closing_time = now_datetime()
		self.status = "Closed"
		if notes:
			self.notes = notes
		self.save()

		return {
			"shift": self.name,
			"totals_by_mode": totals,
			"cash_collected": cash_collected,
			"expected_cash": self.expected_cash,
			"counted_cash": self.counted_cash,
			"difference": self.difference,
		}

	def settlement_totals(self) -> dict[str, float]:
		"""Sum of recorded payments on orders settled under this shift, by mode."""
		rows = frappe.db.sql(
			"""
			select p.mode_of_payment, sum(p.amount)
			from `tabRestaurant Order Payment` p
			join `tabRestaurant Order` o on p.parent = o.name
			where o.shift = %s and o.status = 'Paid'
			group by p.mode_of_payment
			""",
			self.name,
		)
		return {mode: flt(amount) for mode, amount in rows}


def get_open_shift(user: str | None = None) -> str | None:
	return frappe.db.get_value(
		"POS Shift", {"cashier": user or frappe.session.user, "status": "Open"}, "name"
	)
