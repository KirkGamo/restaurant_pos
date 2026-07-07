import frappe
from frappe.model.document import Document


class KOTTicket(Document):
	def on_update(self):
		frappe.publish_realtime("restaurant_pos:update", {"kind": "kot"}, after_commit=True)
