/** The address people use to reach the app, for links in e-mails and redirects. Server only. */
export const siteOrigin = () => process.env.PUBLIC_ORIGIN || process.env.NEXT_PUBLIC_SITE_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000";
