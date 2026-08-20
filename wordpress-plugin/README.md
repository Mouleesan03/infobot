# Infonits Agent Connector

Install `infonits-agent-connector` as a WordPress plugin on client sites that need plugin, theme, PHP, and WordPress health reporting.

1. Zip the `infonits-agent-connector` folder.
2. In WordPress, open Plugins → Add New → Upload Plugin.
3. Activate it, then open Settings → Infonits Agent.
4. Enter the same private value configured as `INFONITS_CONNECTOR_SECRET` in the Infonits Agent runtime.
5. Enable the connector for that website in the Supabase `sites.wordpress_connector_enabled` field.

The endpoint is read-only, requires a time-limited HMAC signature, and never returns passwords, users, content, database credentials, or private keys.
