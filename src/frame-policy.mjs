// Only local optimization panels may be embedded by their own management origin.
export function frameHeaders(pathname) {
 const panel=['/local/ips','/local/ips/','/local/domains','/local/domains/'].includes(pathname);
 return {'X-Frame-Options':panel?'SAMEORIGIN':'DENY',
  'Content-Security-Policy':"frame-ancestors "+(panel?"'self'":"'none'")};
}
