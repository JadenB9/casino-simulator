/** This checkout as Vite's /@fs takes it: forward slashes, and one before a Windows drive's letter. */
export const ROOT = process.cwd().replace(/\\/g, '/').replace(/^(?!\/)/, '/');
