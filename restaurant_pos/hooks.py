app_name = "restaurant_pos"
app_title = "Restaurant POS"
app_publisher = "Kirk"
app_description = "Dine-in restaurant POS with tables and KOT routing"
app_license = "MIT"

required_apps = ["erpnext"]

after_install = "restaurant_pos.install.after_install"

# Serve the SPA for any sub-route (client-side routing safe)
website_route_rules = [
	{"from_route": "/restaurant-pos/<path:app_path>", "to_route": "restaurant-pos"},
]
