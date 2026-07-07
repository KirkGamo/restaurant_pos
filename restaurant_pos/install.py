import frappe

ROLES = ["Restaurant Manager", "Restaurant Cashier", "Kitchen Staff"]


def after_install():
	for role in ROLES:
		if not frappe.db.exists("Role", role):
			frappe.get_doc({"doctype": "Role", "role_name": role, "desk_access": 0}).insert(
				ignore_permissions=True
			)

	if not frappe.db.exists("Kitchen Station", "Main Kitchen"):
		frappe.get_doc({"doctype": "Kitchen Station", "station_name": "Main Kitchen"}).insert(
			ignore_permissions=True
		)

	frappe.db.commit()
