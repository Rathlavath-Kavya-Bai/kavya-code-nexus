# Architecture rules

- Keep AI matcher gateway calls in server-only helpers exposed through a validated server function, so secrets never reach the browser.
- Store owner-managed portfolio media in Lovable Cloud Storage and keep only its metadata in `portfolio_assets`, so files persist across devices and deployments.
- Bind direct portfolio storage reads and writes to the configured owner account; serve only allowlisted public assets through short-lived links created server-side, so visitors retain access without broad bucket permissions.
- Keep internship completion certificate keys separate from course certificate keys in the shared portfolio configuration, so uploads cannot accidentally replace another category's file.