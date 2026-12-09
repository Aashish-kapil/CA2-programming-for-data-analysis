# Deploy the wildfire dashboard

The dashboard uses the existing Azure PostgreSQL database. The Render Blueprint
creates a single free Python web service that serves the frontend and API.

1. In Azure PostgreSQL, connect to `wildfire_intelligence` as its owner.
   Apply `sql/004_create_dashboard_reader.sql` once. In the same psql session,
   run `\password wildfire_dashboard_reader` and choose a strong password.
2. In Render, choose **New → Blueprint** and connect this repository. Select the
   branch containing `render.yaml`. When Render asks for
   `DASHBOARD_DATABASE_URL`, provide the Azure connection string with the
   dashboard reader credentials. Percent-encode reserved characters in the
   username or password.

   ```text
   postgresql://wildfire_dashboard_reader:PASSWORD@SERVER.postgres.database.azure.com:5432/wildfire_intelligence
   ```

   Keep the URL in the Render secret field.
3. In the Render service, open **Connect → Outbound**. On the PostgreSQL
   server's **Networking** page, add firewall rules for the service's outbound
   ranges. Enter each range's first and last IPv4 addresses in the Azure rule.
   To convert a CIDR range to the two addresses, run
   `python3 -c 'import ipaddress,sys; n=ipaddress.ip_network(sys.argv[1]); print(n.network_address, n.broadcast_address)' YOUR_CIDR`.
4. Open the Render URL and confirm all three tabs load. A deployment health
   check only verifies that FastAPI is running. The table requests verify
   the database connection.

Render publishes the dashboard and its three read-only data endpoints at the
service URL. The endpoints exclude pipeline error messages and database
credentials.
